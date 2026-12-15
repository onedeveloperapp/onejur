# The copies' image (docs/PLANO.md 4.5 and 4.8): Node 24 for the bundle, PostgreSQL 17's client and server binaries
# from the PostgreSQL project's apt repository (pg_dump and pg_restore for the dump and the drill; initdb and pg_ctl
# for the drill's own copy, which no cluster of the image's own ever runs), and age. Pinned: the base image by its
# version, PostgreSQL by its major (pg_dump must be at least the server's), age by Debian bookworm's. Built on the VPS
# only by the preparation step (scripts/vps/preparar.mjs --steps copias), checked by hash, never by receber.sh; the
# compose service runs copias.mjs from the release folder, as the worker runs main.mjs.
FROM node:24.14.1-bookworm-slim

ARG PG_MAJOR=17

RUN set -eux; \
  apt-get update; \
  apt-get install -y --no-install-recommends ca-certificates curl gnupg age postgresql-common; \
  sed -ri 's/^#?\s*create_main_cluster\s*=.*/create_main_cluster = false/' /etc/postgresql-common/createcluster.conf; \
  install -d -m 0755 /etc/apt/keyrings; \
  curl -fsSL https://www.postgresql.org/media/keys/ACCC4CF8.asc | gpg --dearmor -o /etc/apt/keyrings/pgdg.gpg; \
  echo "deb [signed-by=/etc/apt/keyrings/pgdg.gpg] https://apt.postgresql.org/pub/repos/apt bookworm-pgdg main" \
    > /etc/apt/sources.list.d/pgdg.list; \
  apt-get update; \
  apt-get install -y --no-install-recommends "postgresql-client-${PG_MAJOR}" "postgresql-${PG_MAJOR}"; \
  apt-get purge -y curl gnupg; \
  apt-get autoremove -y; \
  rm -rf /var/lib/apt/lists/*; \
  "/usr/lib/postgresql/${PG_MAJOR}/bin/pg_dump" --version; \
  "/usr/lib/postgresql/${PG_MAJOR}/bin/initdb" --version; \
  age --version; \
  install -d -m 0700 -o 1001 -g 1001 /trabalho

ENV PG_BIN=/usr/lib/postgresql/${PG_MAJOR}/bin
USER 1001:1001
