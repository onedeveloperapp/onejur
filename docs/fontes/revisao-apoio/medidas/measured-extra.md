# ONE · facts measured on 2026-12-08 after the audit (they settle some of its open questions)

All read-only. They replace estimates in the audit where they differ.

## The shared VPS (Hostinger KVM 4, Campinas, Brazil; shared with another product, Orkestree)

- 4 vCPU, 15,992 MB RAM (5,722 used, 10,269 available), swap 4,095 MB (1,042 used), disk 193 GB (28 GB used), load average 0.50 / 0.28 / 0.17, up 26 days.
- Real memory in use by ONE's containers (docker stats, one sample, the clock in the middle of a beat):
  - Clock stack: relogio 330 MB of a 768 MB limit (51% of a CPU at that moment), navegador 100 MB of 2 GB, artes 225 MB of 1 GB, conversor 48 MB of 384 MB, conversor-office (Gotenberg + LibreOffice) 7.5 MB of 1 GB. Sum about 712 MB against 5.15 GB of limits.
  - Attendance stack: chatwoot-rails 325 MB of 1.17 GB, chatwoot-sidekiq 364 MB of 1 GB, its Postgres 31 MB of 768 MB, its Redis 4 MB of 256 MB (Chatwoot in all about 725 MB), OpenWA 1.04 GB of 3 GB. Sum about 1.77 GB against 6.15 GB of limits.
  - ONE in all: about 2.5 GB in real use against about 11.3 GB of limits. The other product's stack uses about 2.3 GB more; the edge Caddy 41 MB.
- So the server is not short of memory or CPU today: the limits are ceilings. Retiring Chatwoot frees about 725 MB; OpenWA is the largest single consumer (1.04 GB with the numbers connected today).
- The VPS is in Brazil and the database in Virginia (us-east-1): every call of the clock pays that round trip.

## CI and deploy (GitHub Actions, run of 2026-12-08 02:03Z, commit 087585af)

- `verify` job: 22 min 35 s. Steps: npm ci 1 min 17 s; harness checks 1 s; lint 1 min 22 s; typecheck 13 min 41 s; tests 3 min 41 s; check:messages and check:db-refs 1 s; build 2 min 25 s.
- `database` job: 15 min 15 s. Steps: npm ci 1 min 13 s; test:db:embedded (migrations + pgTAP) 12 min 53 s; test:db:roundtrip 55 s.
- `deploy` workflow: 7 to 10 min per push, started at the same second as CI, not after it.
- Observed: on 2026-12-06 07:42Z (commit d3c877d5) the CI run failed and the deploy of the same commit succeeded. The deploy does not wait for CI: confirmed in the run history, not only in the workflow file.
- Last eight CI runs: 17 to 23 minutes each.

## What the production build really ships (route table of `next build` in that CI run; "First Load JS" is gzip)

- Shared by every route: 103 kB. Middleware: 103 kB.
- Every route is dynamic (ƒ): the public site too. Static: only robots.txt, sitemap.xml, the manifest and the Open Graph images.
- Logged area: /inicio 772 kB; /casos/[id] 758 kB (154 kB of its own); /settings/security 745 kB; /configurar/direito-do-passageiro 711 kB; /atendimento 689 kB; /controladoria 668 kB; /settings 646 kB; /aprovacoes 640 kB; /protocolo 615 kB; /agenda 608 kB; /publicacoes 585 kB; /casos 578 kB; /prazos 542 kB; /trabalho-do-one 545 kB; /financeiro 368 kB; /tarefas 281 kB; /numeros 270 kB.
- Pages a client or a visitor opens, often on a phone: /c/[token] 469 kB; /c/[token]/assinar 407 kB; /acordo/[token] 374 kB; /parceria/[token] 367 kB; /vaga/[token] 302 kB; /auth/sign-in 302 kB.
- Public site: home 201 kB; /espera 223 kB; /contato 203 kB; legal pages 121 kB; blog article 257 kB.
- Operator console: 196 to 513 kB.
- On top of the JavaScript, every HTML document carries the message catalog inline (about 996 kB minified, about 250 kB gzip: the audit's measure of the file; not re-measured on the wire).
- The audit's estimates were close for the logged area (650 to 750 kB for the shell) and low for the client's link (350 to 400 kB estimated, 469 kB measured).

## Session tokens

- The project's auth server publishes one ES256 key at `/auth/v1/.well-known/jwks.json`, so local verification of the session (auth-js `getClaims`) is possible without changing the project. The anon key is still a legacy HS256 JWT. Whether today's access tokens are already signed with the ES256 key was not checked (reading the `alg` of one access token's header settles it).
- Auth settings: sign-ups enabled, e-mail confirmation required.
