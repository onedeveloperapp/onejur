#!/usr/bin/env bash
# The preparation of the shared VPS (docs/PLANO.md 3.1 and 4.5), run as root on the server by
# scripts/vps/preparar.mjs, which sends this file and the ones it installs from one commit of the repository. Every
# step can run again and leaves the server as it found it when nothing changed.
#
#   preparar.sh base                      the shared base, once per server: updates, SSH by key only, the firewall,
#                                         Docker without root for each project, the rootful daemon off
#   preparar.sh projeto <user>            a project's own user, with its own Docker without root: a project never
#                                         joins the docker group, so it reads nothing of another project
#   preparar.sh onejur <env> <dir> <sha256 of receber.sh> <sha256 of compose.yml>
#                                         OneJur's environment in /opt/onejur/<env>, the two files installed only
#                                         when their bytes match the hashes the repository's commit gives
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive

say() { printf '%s\n' "$*"; }
[ "$(id -u)" = 0 ] || {
  say "run as root" >&2
  exit 1
}

base() {
  apt-get update -q
  apt-get -y -q -o Dpkg::Options::=--force-confdef -o Dpkg::Options::=--force-confold full-upgrade
  apt-get install -y -q ca-certificates curl ufw unattended-upgrades uidmap dbus-user-session slirp4netns python3

  # SSH: keys only. The drop-in sorts before the cloud image's own, and sshd keeps the first value it reads.
  cat >/etc/ssh/sshd_config.d/10-base.conf <<'EOF'
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin prohibit-password
EOF
  sshd -t
  systemctl reload ssh
  [ "$(sshd -T | awk '$1 == "passwordauthentication" {print $2}')" = no ] || {
    say "sshd still takes passwords" >&2
    exit 1
  }

  # The firewall: SSH only. A project that serves addresses opens its own ports.
  ufw default deny incoming >/dev/null
  ufw default allow outgoing >/dev/null
  ufw allow OpenSSH >/dev/null
  ufw --force enable >/dev/null

  # Docker from Docker's own repository, with the pieces for a daemon per user.
  if [ ! -f /etc/apt/sources.list.d/docker.list ]; then
    install -m 0755 -d /etc/apt/keyrings
    curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
    chmod a+r /etc/apt/keyrings/docker.asc
    printf 'deb [arch=%s signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu %s stable\n' \
      "$(dpkg --print-architecture)" "$(. /etc/os-release && printf '%s' "$VERSION_CODENAME")" \
      >/etc/apt/sources.list.d/docker.list
    apt-get update -q
  fi
  apt-get install -y -q docker-ce docker-ce-cli containerd.io docker-compose-plugin docker-ce-rootless-extras
  # The rootful daemon stays off: its socket is worth root, and each project runs its own daemon without it.
  systemctl disable --now docker.service docker.socket >/dev/null 2>&1 || true

  # Ubuntu 24.04 confines unprivileged user namespaces: rootlesskit gets a profile that allows them.
  if ! grep -rqs '/usr/bin/rootlesskit' /etc/apparmor.d/; then
    cat >/etc/apparmor.d/usr.bin.rootlesskit <<'EOF'
abi <abi/4.0>,
include <tunables/global>

/usr/bin/rootlesskit flags=(unconfined) {
  userns,

  include if exists <local/usr.bin.rootlesskit>
}
EOF
    apparmor_parser -r /etc/apparmor.d/usr.bin.rootlesskit
  fi

  # A user's daemon may cap a container's memory and CPU only with these controllers delegated to it.
  install -d /etc/systemd/system/user@.service.d
  cat >/etc/systemd/system/user@.service.d/delegate.conf <<'EOF'
[Service]
Delegate=cpu cpuset io memory pids
EOF
  systemctl daemon-reload
  say "base: ready ($(docker --version))"
}

projeto() {
  local user="$1"
  [[ "$user" =~ ^[a-z][a-z0-9-]{1,30}$ ]] || {
    say "a project user is lowercase letters, digits and dashes" >&2
    exit 2
  }
  id "$user" >/dev/null 2>&1 || useradd --create-home --shell /bin/bash "$user"
  grep -q "^$user:" /etc/subuid && grep -q "^$user:" /etc/subgid || {
    say "useradd gave $user no subordinate ids: a daemon without root needs them" >&2
    exit 1
  }
  install -d -m 700 -o "$user" -g "$user" "/home/$user/.ssh"
  touch "/home/$user/.ssh/authorized_keys"
  chown "$user:$user" "/home/$user/.ssh/authorized_keys"
  chmod 600 "/home/$user/.ssh/authorized_keys"

  local uid
  uid="$(id -u "$user")"
  loginctl enable-linger "$user"
  for _ in $(seq 1 30); do
    [ -S "/run/user/$uid/bus" ] && break
    sleep 1
  done
  as_user() {
    runuser -u "$user" -- env HOME="/home/$user" XDG_RUNTIME_DIR="/run/user/$uid" \
      DBUS_SESSION_BUS_ADDRESS="unix:path=/run/user/$uid/bus" "$@"
  }
  if ! as_user systemctl --user is-active --quiet docker.service; then
    as_user dockerd-rootless-setuptool.sh install >/dev/null
  fi
  as_user systemctl --user enable --quiet docker.service
  as_user docker context use rootless >/dev/null
  as_user docker info --format '{{.SecurityOptions}}' | grep -q rootless || {
    say "the daemon of $user is not rootless" >&2
    exit 1
  }
  say "projeto $user: its own Docker without root, at /run/user/$uid/docker.sock"
}

onejur() {
  local env_name="$1" dir="$2" want_receber="$3" want_compose="$4"
  case "$env_name" in dev | staging | prod) ;; *)
    say "the environment is dev, staging or prod" >&2
    exit 2
    ;;
  esac
  id onejur >/dev/null 2>&1 || {
    say "run preparar.sh projeto onejur first" >&2
    exit 1
  }
  [ "$(sha256sum "$dir/receber.sh" | cut -d' ' -f1)" = "$want_receber" ] || {
    say "refused: receber.sh does not match the commit's hash" >&2
    exit 1
  }
  [ "$(sha256sum "$dir/compose.yml" | cut -d' ' -f1)" = "$want_compose" ] || {
    say "refused: compose.yml does not match the commit's hash" >&2
    exit 1
  }
  install -d -m 750 -o onejur -g onejur /opt/onejur "/opt/onejur/$env_name"
  # The delivery key can run receber.sh but never change it, nor the compose file it reads.
  install -m 755 -o root -g root "$dir/receber.sh" /opt/onejur/receber.sh
  install -m 644 -o root -g root "$dir/compose.yml" "/opt/onejur/$env_name/compose.yml"
  if [ ! -f "/opt/onejur/$env_name/worker.env" ]; then
    install -m 600 -o onejur -g onejur /dev/null "/opt/onejur/$env_name/worker.env"
  fi
  say "onejur $env_name: receber.sh $(printf '%.12s' "$want_receber"), compose.yml $(printf '%.12s' "$want_compose")"
}

case "${1:-}" in
  base) base ;;
  projeto) projeto "${2:?the user}" ;;
  onejur) onejur "${2:?the environment}" "${3:?the folder}" "${4:?the hash of receber.sh}" "${5:?the hash of compose.yml}" ;;
  *)
    say "usage: preparar.sh base | projeto <user> | onejur <env> <dir> <sha256 receber.sh> <sha256 compose.yml>" >&2
    exit 2
    ;;
esac
