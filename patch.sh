#!/usr/bin/env bash
set -euo pipefail
umask 077
script_directory=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
mode=${1:-check}
container_name=${2:-}
case "$mode" in
  check|apply|verify|rollback) ;;
  *) echo 'Usage: bash patch.sh {check|apply|verify} [container] or rollback <container> <backup.json>' >&2; exit 2;;
esac
if [[ "$mode" == rollback && -z "$container_name" ]]; then
  echo 'Rollback requires an explicit container name or ID and backup path.' >&2
  exit 2
fi
if [[ -z "$container_name" ]]; then
  running_containers=$(docker ps --no-trunc --format '{{.ID}} {{.Names}}')
  compatible_ids=()
  compatible_names=()
  while read -r candidate_id candidate_name; do
    [[ -n "$candidate_id" ]] || continue
    if docker exec -i "$candidate_id" node - check < "$script_directory/patch.js" > /dev/null 2>&1; then
      compatible_ids+=("$candidate_id")
      compatible_names+=("$candidate_name")
    fi
  done <<< "$running_containers"
  case ${#compatible_ids[@]} in
    0) echo 'No running compatible n8n container found. Specify a container explicitly to diagnose compatibility.' >&2; exit 1;;
    1) container_name=${compatible_ids[0]}
       echo "Automatically selected container: ${compatible_names[0]} ($container_name)" >&2;;
    *) echo 'Multiple compatible containers found. Specify one explicitly:' >&2
       printf '  %s\n' "${compatible_names[@]}" >&2
       exit 1;;
  esac
fi
case "$mode" in
  check|verify) docker exec -i "$container_name" node - "$mode" < "$script_directory/patch.js" ;;
  apply)
    patch_status=$(docker exec -i "$container_name" node - status < "$script_directory/patch.js")
    case "$patch_status" in
      all-patched)
        if docker exec -i "$container_name" node - verify < "$script_directory/patch.js"; then
          echo 'Patch is already installed; patch-anchor and syntax verification succeeded. No restart required.'
          exit 0
        fi
        echo 'Patch is reported as installed, but patch-anchor and syntax verification failed. No files were modified and no backup was created.' >&2
        exit 1
        ;;
      all-original) ;;
      partially-patched)
        echo 'Installation is partially patched; refusing to create a backup or modify files. Restore a consistent installation or use a trusted existing backup before retrying.' >&2
        exit 1
        ;;
      *)
        echo "Unexpected patch status: $patch_status. No files were modified and no backup was created." >&2
        exit 1
        ;;
    esac
    backup_directory=${N8N_PATCH_BACKUP_DIR:-"$HOME/n8n-openai-patch-backups"}
    mkdir -p -m 700 -- "$backup_directory"
    if [[ ! -d "$backup_directory" || -L "$backup_directory" ]]; then
      echo "Backup directory must be a real directory, not a symlink: $backup_directory" >&2
      exit 1
    fi
    if [[ $(stat -c '%u' -- "$backup_directory") != $(id -u) ]]; then
      echo "Backup directory must be owned by the current user: $backup_directory" >&2
      exit 1
    fi
    backup_mode=$(stat -c '%a' -- "$backup_directory")
    if (( (8#$backup_mode & 0022) != 0 )); then
      echo "Backup directory must not be writable by group or others: $backup_directory" >&2
      exit 1
    fi
    backup_file=$(mktemp "$backup_directory/backup.XXXXXXXX.json")
    docker exec -i "$container_name" node - backup < "$script_directory/patch.js" > "$backup_file"
    echo "Backup: $backup_file"
    # Node reads its program from an argument so stdin remains available for backup data.
    docker exec -i -u 0 "$container_name" node -e "$(cat "$script_directory/patch.js")" -- unused apply < "$backup_file"
    if ! docker exec -i "$container_name" node - verify < "$script_directory/patch.js"; then
      echo 'Post-apply verification failed; restoring from the backup.' >&2
      if docker exec -i -u 0 "$container_name" node -e "$(cat "$script_directory/rollback.js")" < "$backup_file"; then
        echo 'Automatic rollback succeeded.' >&2
      else
        echo "Automatic rollback failed. Restore manually with: bash patch.sh rollback $container_name $backup_file" >&2
      fi
      exit 1
    fi
    ;;
  rollback)
    backup_file=${3:?Provide backup JSON path}
    docker exec -i -u 0 "$container_name" node -e "$(cat "$script_directory/rollback.js")" < "$backup_file"
    ;;
  *) echo 'Usage: bash patch.sh {check|apply|verify} [container] or rollback <container> <backup.json>' >&2; exit 2;;
esac
