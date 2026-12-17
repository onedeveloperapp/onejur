# @onejur/radar

The public counts the Radar reads (parity MK-067, MK-068; `docs/PLANO.md` F12), each behind an interface with a real source, a fake and one contract test (`src/contract.test.ts`, with the answers recorded on 2026-12-03 under `src/recorded/`). Counts only, never a person. Carried from the old ONE's package of the same name (rule 3), with the client renamed `OneJur-Radar/1.0`.

- `BarSource`, `OabBarSource`: the bar's own table of lawyers per seccional (`oab.org.br/institucionalconselhofederal/quadroadvogados`), updated by the bar every day at 00:01. Read only when its columns are the known ones and all 27 states are in it.
- `PopulationSource`, `IbgePopulationSource`: the IBGE's estimate of the resident population of each municipality (aggregates API, table 6579, the latest year, 5,571 municipalities in 2026), by its 7-digit code.

The worker's `ref.radar_read` (lane `external`, one job per source at the instant `ref.radar_sources` stores: the bar once a day, the IBGE once a month) reads them through `apps/web/src/infra/radar.ts` and records them with `worker.radar_bar_saved` and `worker.radar_population_saved`, which keep `ref.radar_states`. `RADAR_FAKE=1`, never in production, reads the fakes with invented counts; work of no firm reaches the real sources elsewhere.

What joins later (MK-083, waiting on the owner): the demand by area and region. The DataJud's public API is restricted by its terms of use (v1.2, 3.3 and 3.8: non-commercial ends only), so that source waits for the opinion (D39).
