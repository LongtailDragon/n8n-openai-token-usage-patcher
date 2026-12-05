#!/usr/bin/env bash
set -euo pipefail

repository_root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
temporary_directory=$(mktemp -d)
trap 'rm -rf -- "$temporary_directory"' EXIT

mkdir -p "$temporary_directory/bin" "$temporary_directory/private-backups"
cat > "$temporary_directory/bin/docker" <<'DOCKER'
#!/usr/bin/env bash
set -euo pipefail

case " $* " in
  *" node - status "*)
    printf '%s\n' status >> "$DOCKER_LOG"
    printf '%s\n' all-original
    ;;
  *)
    printf '%s\n' unexpected >> "$DOCKER_LOG"
    echo 'Docker must not run an operation other than status when the backup directory is unsafe' >&2
    exit 99
    ;;
esac
DOCKER
chmod +x "$temporary_directory/bin/docker"
export DOCKER_LOG="$temporary_directory/docker.log"
ln -s "$temporary_directory/private-backups" "$temporary_directory/backup-link"

if [[ ! -L "$temporary_directory/backup-link" ]]; then
    echo 'Skipping symlink test: this shell does not preserve symbolic links.'
    exit 0
fi

set +e
PATH="$temporary_directory/bin:$PATH" \
N8N_PATCH_BACKUP_DIR="$temporary_directory/backup-link" \
bash "$repository_root/patch.sh" apply test-n8n > "$temporary_directory/output.log" 2>&1
status=$?
set -e

if [[ $status -eq 0 ]]; then
    echo 'Expected apply to reject a symlink backup directory' >&2
    exit 1
fi

grep -F 'Backup directory must be a real directory, not a symlink' "$temporary_directory/output.log" > /dev/null
[[ -z $(ls -A "$temporary_directory/private-backups") ]]
[[ $(<"$DOCKER_LOG") == 'status' ]]
