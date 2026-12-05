#!/usr/bin/env bash
set -euo pipefail

repository_root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
temporary_directory=$(mktemp -d)
trap 'rm -rf -- "$temporary_directory"' EXIT

mkdir -p "$temporary_directory/bin"
cat > "$temporary_directory/bin/docker" <<'DOCKER'
#!/usr/bin/env bash
set -euo pipefail

case " $* " in
  *" node - status "*)
    printf '%s\n' status >> "$DOCKER_LOG"
    printf '%s\n' "${PATCH_STATUS:-all-original}"
    ;;
  *" node - backup "*)
    printf '%s\n' backup >> "$DOCKER_LOG"
    printf '%s' '{"test":"backup"}'
    ;;
  *" node - verify "*)
    printf '%s\n' verify >> "$DOCKER_LOG"
    if [[ "${PATCH_STATUS:-all-original}" == all-patched && -z "${PATCH_VERIFY_FAIL:-}" ]]; then
      exit 0
    fi
    echo 'simulated verification failure' >&2
    exit 1
    ;;
  *" -- unused apply "*)
    printf '%s\n' apply >> "$DOCKER_LOG"
    ;;
  *" -u 0 "*)
    printf '%s\n' rollback >> "$DOCKER_LOG"
    ;;
  *)
    echo "Unexpected docker command: $*" >&2
    exit 2
    ;;
esac
DOCKER
chmod +x "$temporary_directory/bin/docker"

export PATH="$temporary_directory/bin:$PATH"
export DOCKER_LOG="$temporary_directory/docker.log"
export N8N_PATCH_BACKUP_DIR="$temporary_directory/backups"

set +e
bash "$repository_root/patch.sh" apply test-n8n > "$temporary_directory/output.log" 2>&1
status=$?
set -e

if [[ $status -eq 0 ]]; then
    echo 'Expected apply to fail when verification fails' >&2
    exit 1
fi

expected=$'status\nbackup\napply\nverify\nrollback'
actual=$(<"$DOCKER_LOG")
if [[ "$actual" != "$expected" ]]; then
    printf 'Expected docker operations:\n%s\nActual docker operations:\n%s\n' "$expected" "$actual" >&2
    exit 1
fi

grep -F 'Automatic rollback succeeded.' "$temporary_directory/output.log" > /dev/null

run_noop() {
    : > "$DOCKER_LOG"
    rm -rf -- "$temporary_directory/noop-backups"
    PATCH_STATUS=all-patched N8N_PATCH_BACKUP_DIR="$temporary_directory/noop-backups" \
        bash "$repository_root/patch.sh" apply test-n8n > "$temporary_directory/noop-output.log" 2>&1
    [[ ! -e "$temporary_directory/noop-backups" ]]
    [[ $(<"$DOCKER_LOG") == $'status\nverify' ]]
    grep -F 'Patch is already installed; patch-anchor and syntax verification succeeded. No restart required.' "$temporary_directory/noop-output.log" > /dev/null
}

run_partial_abort() {
    : > "$DOCKER_LOG"
    rm -rf -- "$temporary_directory/partial-backups"
    set +e
    PATCH_STATUS=partially-patched N8N_PATCH_BACKUP_DIR="$temporary_directory/partial-backups" \
        bash "$repository_root/patch.sh" apply test-n8n > "$temporary_directory/partial-output.log" 2>&1
    status=$?
    set -e
    [[ $status -ne 0 ]]
    [[ ! -e "$temporary_directory/partial-backups" ]]
    [[ $(<"$DOCKER_LOG") == 'status' ]]
    grep -F 'Installation is partially patched; refusing to create a backup or modify files.' "$temporary_directory/partial-output.log" > /dev/null
}

run_integrity_failure() {
    : > "$DOCKER_LOG"
    rm -rf -- "$temporary_directory/integrity-backups"
    set +e
    PATCH_STATUS=all-patched PATCH_VERIFY_FAIL=1 N8N_PATCH_BACKUP_DIR="$temporary_directory/integrity-backups" \
        bash "$repository_root/patch.sh" apply test-n8n > "$temporary_directory/integrity-output.log" 2>&1
    status=$?
    set -e
    [[ $status -ne 0 ]]
    [[ ! -e "$temporary_directory/integrity-backups" ]]
    [[ $(<"$DOCKER_LOG") == $'status\nverify' ]]
    grep -F 'Patch is reported as installed, but patch-anchor and syntax verification failed. No files were modified and no backup was created.' "$temporary_directory/integrity-output.log" > /dev/null
}

run_symlink_backup_directory_rejection() {
    : > "$DOCKER_LOG"
    local backup_target="$temporary_directory/symlink-backup-target"
    local backup_link="$temporary_directory/symlink-backup-link"
    mkdir -p "$backup_target"
    if ! ln -s "$backup_target" "$backup_link" 2> "$temporary_directory/symlink-error.log" || [[ ! -L "$backup_link" ]]; then
        echo 'Skipping symbolic-link backup-directory test: environment does not support symbolic links.' >&2
        return 0
    fi

    set +e
    PATCH_STATUS=all-original N8N_PATCH_BACKUP_DIR="$backup_link" \
        bash "$repository_root/patch.sh" apply test-n8n > "$temporary_directory/symlink-output.log" 2>&1
    status=$?
    set -e

    [[ $status -ne 0 ]]
    grep -F 'Backup directory must be a real directory, not a symlink' "$temporary_directory/symlink-output.log" > /dev/null
    [[ -z $(ls -A "$backup_target") ]]
    [[ $(<"$DOCKER_LOG") == 'status' ]]
}

run_noop
run_partial_abort
run_integrity_failure
run_symlink_backup_directory_rejection
