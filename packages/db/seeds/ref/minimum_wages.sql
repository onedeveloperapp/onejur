-- The minimum wage by the day it is in force (rule 4), as the act that set it, from the old platform's rows of
-- 2026-12-08 (C:\AppsProjects\_sementes-one-2026-12-08). Inserted once.
insert into ref.minimum_wages (valid_from, cents, act) values
  ($q$2022-01-01$q$::date, 121200, $q$Medida Provisória 1.091/2021$q$),
  ($q$2023-01-01$q$::date, 130200, $q$Medida Provisória 1.143/2022$q$),
  ($q$2023-05-01$q$::date, 132000, $q$Medida Provisória 1.172/2023, convertida na Lei 14.663/2023$q$),
  ($q$2024-01-01$q$::date, 141200, $q$Decreto 11.864/2023$q$),
  ($q$2025-01-01$q$::date, 151800, $q$Decreto 12.342/2024$q$),
  ($q$2026-01-01$q$::date, 162100, $q$Decreto 12.797/2025$q$)
on conflict (valid_from) do nothing;
