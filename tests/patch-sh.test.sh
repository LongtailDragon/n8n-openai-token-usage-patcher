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
  *" node - backup "*)
    printf '%s\n' backup >> "$DOCKER_LOG"
    printf '%s' '{"test":"backup"}'
    ;;
  *" node - verify "*)
    printf '%s\n' verify >> "$DOCKER_LOG"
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

expected=$'backup\napply\nverify\nrollback'
actual=$(<"$DOCKER_LOG")
if [[ "$actual" != "$expected" ]]; then
    printf 'Expected docker operations:\n%s\nActual docker operations:\n%s\n' "$expected" "$actual" >&2
    exit 1
fi

grep -F 'Automatic rollback succeeded.' "$temporary_directory/output.log" > /dev/null
