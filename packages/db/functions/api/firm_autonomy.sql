-- What OneJur decides alone in the reader's firm (parity IA-018, IA-023): every decision of the core, and those of
-- the modules the firm has (with the module's name), each with its stage and order, the modes it allows, the
-- platform's default, what the firm chose (with who and when), how it is taken now (a decision the operator holds, or
-- whose task the operator keeps in approval, is a person's: held says so, never the operator's reason), the share a
-- person checks, whether it is a lawyer's own act, and whether the reader may change it (who decides for the
-- firm: private.decides). The books' decisions show only once the firm opened its books (FI-081).
drop function if exists api.firm_autonomy();
create or replace function api.firm_autonomy()
returns table (
  key text,
  stage text,
  "position" int,
  module_key text,
  module_name text,
  lawyer_act boolean,
  modes text[],
  default_mode text,
  chosen text,
  mode text,
  sample_percent int,
  held boolean,
  changed_by_name text,
  changed_at timestamptz,
  can_change boolean
)
language sql stable security definer set search_path = ''
as $$
  select d.key, d.stage, d.position, d.module_key, rm.name, d.lawyer_act, d.modes, d.default_mode, f.mode, m.mode,
         case when m.mode = 'sampled' then m.sample_percent else coalesce(f.sample_percent, 20) end,
         d.held or coalesce(t.ceiling = 'approval', false),
         p.display_name, f.changed_at,
         (select private.decides())
  from ai.autonomy_decisions d
  left join ai.firm_autonomy f on f.org_id = (select private.firm()) and f.decision = d.key
  left join ai.tasks t on t.key = d.task
  left join core.profiles p on p.id = f.changed_by
  left join ref.modules rm on rm.key = d.module_key
  cross join lateral private.autonomy_mode((select private.firm()), d.key) m
  where (select private.firm()) is not null and (select private.aal_ok())
    and (d.module_key is null or exists (
      select 1 from core.firm_modules fm where fm.org_id = (select private.firm()) and fm.module_key = d.module_key
    ))
    -- The books' two decisions (FI-081) show only once the firm opened its books, as a module's only to who has it.
    and (d.stage <> 'financeiro' or private.finance_opened_on((select private.firm())) is not null)
  order by d.module_key nulls first, d.position
$$;
