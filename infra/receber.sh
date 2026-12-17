#!/usr/bin/env bash
# The one command a deploy key may run on the VPS (docs/PLANO.md 4.5). It takes the worker's package of the app on its
# input (a tar holding main.mjs, navegador.mjs, copias.mjs, their maps, pagina.js and manifest.json, as
# apps/web/worker/build.mjs makes them) for one environment, refuses anything else, checks every file against the
# manifest's hash, installs it as releases/<commit>, points the environment at it and recreates the worker service
# alone; the browser and the copies follow where they exist, and the office suite and WhatsApp Web's OpenWA beside it are
# started when they are not running (its image pinned by the compose file, never by the package). A worker that does not
# stay up is refused and the one before it comes back; the last ten releases are kept. The compose file and the
# env files reach the server only by the preparation step, checked by hash, never through here: a package can bring
# no compose file, Dockerfile or volume, so the key that delivers it is worth no more than the app's own code.
#
#   receber.sh dev|staging|prod < package.tar
set -euo pipefail

case "${1:-}" in
  dev | staging | prod) env_name="$1" ;;
  *)
    echo "usage: receber.sh dev|staging|prod < package.tar" >&2
    exit 2
    ;;
esac
root="/opt/onejur/$env_name"
[ -f "$root/compose.yml" ] || {
  echo "refused: $root has no compose.yml; run the preparation step first" >&2
  exit 1
}
# Wherever it was called from (the deploy key's home, or root's folder through runuser), it works from its own.
cd "$root"

exec 9>"$root/.receber.lock"
flock -n 9 || {
  echo "refused: another delivery to $env_name is running" >&2
  exit 1
}

# The secrets of each service stay apart (docs/PLANO.md 4.5 and F9): an env file holding a name its service must not
# have stops the delivery before anything changes. Only the names are read, never a value: no service but navegador
# has the court logins' private keys; the worker has neither the postgres login nor the secret key; the copies have no
# AI key and no vault; OpenWA has its own key and nothing of OneJur's (the user, 2026-12-15).
forbidden_names() {
  case "$1" in
    worker.env) echo "COURT_LOGIN_KEYS DUMP_DATABASE_URL BACKUP_DRILL_IDENTITY SUPABASE_SECRET_KEY" ;;
    navegador.env) echo "VAULT_KEYS DUMP_DATABASE_URL BACKUP_DRILL_IDENTITY SUPABASE_SECRET_KEY" ;;
    copias.env) echo "VAULT_KEYS COURT_LOGIN_KEYS ANTHROPIC_API_KEY GEMINI_API_KEY" ;;
    openwa.env) echo "VAULT_KEYS COURT_LOGIN_KEYS DUMP_DATABASE_URL BACKUP_DRILL_IDENTITY SUPABASE_SECRET_KEY DATABASE_URL ANTHROPIC_API_KEY GEMINI_API_KEY" ;;
  esac
}
for file in worker.env navegador.env copias.env openwa.env; do
  [ -f "$root/$file" ] || continue
  names="$(sed -n 's/^[[:space:]]*\([A-Za-z_][A-Za-z0-9_]*\)=.*/\1/p' "$root/$file")"
  for name in $(forbidden_names "$file"); do
    if printf '%s\n' "$names" | grep -qx "$name"; then
      echo "refused: $file holds $name, which its service must not have" >&2
      exit 1
    fi
  done
done

umask 027
mkdir -p "$root/releases"
incoming="$(mktemp -d "$root/releases/.receiving.XXXXXX")"
tar -x -C "$incoming" -f - --no-same-owner --no-same-permissions

for path in "$incoming"/* "$incoming"/.[!.]*; do
  [ -e "$path" ] || [ -L "$path" ] || continue
  name="$(basename "$path")"
  case "$name" in
    main.mjs | main.mjs.map | navegador.mjs | navegador.mjs.map | copias.mjs | copias.mjs.map | render.mjs | render.mjs.map | \
      pagina.js | manifest.json)
      if [ ! -f "$path" ] || [ -L "$path" ]; then
        echo "refused: $name is not a plain file" >&2
        exit 1
      fi
      ;;
    *)
      echo "refused: $name is not part of the app's package" >&2
      exit 1
      ;;
  esac
done

commit="$(
  python3 - "$incoming" <<'PY'
import hashlib, json, os, re, sys
folder = sys.argv[1]
manifest = json.load(open(os.path.join(folder, "manifest.json")))
commit = manifest.get("commit", "")
if not re.fullmatch(r"[0-9a-f]{40}", commit):
    sys.exit("refused: the manifest names no commit")
files = manifest.get("files", {})
if set(files) != {"main.mjs", "main.mjs.map", "navegador.mjs", "navegador.mjs.map", "copias.mjs", "copias.mjs.map",
                  "render.mjs", "render.mjs.map", "pagina.js"}:
    sys.exit("refused: the manifest lists other files than the worker's")
for name, expected in files.items():
    with open(os.path.join(folder, name), "rb") as f:
        if hashlib.sha256(f.read()).hexdigest() != expected:
            sys.exit("refused: " + name + " does not match its hash")
print(commit)
PY
)"

if [ -d "$root/releases/$commit" ]; then
  rm -rf "$incoming"
  echo "release $commit is already installed"
else
  # The daemon runs without root: the container's user 1001 is a subordinate id of the project's user, so it reads
  # the release as any other user would. The environment's folder (mode 750) keeps the server's other users out.
  chmod 755 "$root/releases" "$incoming"
  chmod 644 "$incoming"/*
  mv "$incoming" "$root/releases/$commit"
fi
before="$(sed -n 's/^COMMIT=//p' "$root/.env" 2>/dev/null || true)"
compose() { docker compose --project-directory "$root" -f "$root/compose.yml" "$@"; }

# Points the environment at a release and says whether its worker stayed up: running ten seconds later, with no restart
# of its own in between.
run_release() {
  printf 'COMMIT=%s\n' "$1" >"$root/.env.next"
  mv "$root/.env.next" "$root/.env"
  compose up -d --no-deps worker
  local id restarts
  id="$(compose ps -aq worker)"
  restarts="$(docker inspect -f '{{.RestartCount}}' "$id")"
  sleep 10
  [ "$(docker inspect -f '{{.State.Status}} {{.RestartCount}}' "$id")" = "running $restarts" ]
}

if ! run_release "$commit"; then
  if [ -n "$before" ] && [ "$before" != "$commit" ] && [ -d "$root/releases/$before" ]; then
    run_release "$before" || true
    echo "refused: the worker of $commit does not stay up; $env_name is back at $before" >&2
  else
    echo "refused: the worker of $commit does not stay up" >&2
  fi
  rm -rf "${root:?}/releases/$commit"
  exit 1
fi
# OneJur's browser takes the same release where its service and its environment exist; one that does not stay up is
# said, never a reason to refuse the worker.
if compose config --services | grep -qx navegador && [ -f "$root/navegador.env" ]; then
  compose up -d --no-deps navegador || echo "the browser of $env_name did not start" >&2
fi
# So do the copies, where their service exists and copias.env holds the dump's login (docs/PLANO.md 4.8): never a
# reason to refuse the worker, and a new release waits for the copy under way (its stop_grace_period).
if compose config --services | grep -qx copias && grep -qs '^DUMP_DATABASE_URL=' "$root/copias.env"; then
  compose up -d --no-deps copias || echo "the copies of $env_name did not start" >&2
fi
if compose config --services | grep -qx office; then
  compose up -d --no-deps office
fi
# The Artes' browser (render) takes the same release; one that does not start is said, never a reason to refuse the
# worker: an art waits in the queue for it.
if compose config --services | grep -qx render; then
  compose up -d --no-deps render || echo "the Artes of $env_name did not start" >&2
fi
# WhatsApp Web's OpenWA (the user, 2026-12-15) runs where openwa.env holds its key; brought up when it is not running,
# never recreated by a release of the worker, so its sessions stay linked.
if compose config --services | grep -qx openwa && grep -qs '^API_MASTER_KEY=' "$root/openwa.env"; then
  compose up -d --no-deps openwa || echo "the OpenWA of $env_name did not start" >&2
fi
# The ten latest releases stay, the running one always among them.
ls -1t "$root/releases" | tail -n +11 | while read -r old; do
  [ "$old" = "$commit" ] || rm -rf "${root:?}/releases/${old:?}"
done
echo "the worker of $env_name now runs $commit"
