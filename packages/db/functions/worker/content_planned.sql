-- The firm's weeks as the rule conteudo-v1 planned them (parity MK-041; mkt.content_plan), kept in the transaction
-- that ends the job: each idea to its day and network (a carousel, 4:5 on Instagram and 1:1 on LinkedIn, as the rule's
-- ratioOf), with its pauta owed to OneJur (mkt.content_write). A slot whose idea is no longer one, whose day is taken
-- or outside the two weeks ahead, or whose network the firm does not have, is left out. OneJur plans again tomorrow
-- at six in Brasília. Answers how many it planned.
create or replace function worker.content_planned(p_org uuid, p_slots jsonb, p_rule text) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  s mkt.settings;
  slot jsonb;
  v_today date := private.brasilia_today();
  v_day date;
  v_network text;
  v_id uuid;
  v int := 0;
begin
  if coalesce(p_rule, '') !~ '^[a-z]+-v[0-9]+$' then
    raise exception 'rule_invalid' using errcode = '22023';
  end if;
  select * into s from mkt.settings x where x.org_id = p_org and x.content_since is not null for update;
  if not found then
    return 0;
  end if;
  for slot in select e.value from jsonb_array_elements(coalesce(p_slots, '[]'::jsonb)) e loop
    continue when jsonb_typeof(slot) <> 'object'
               or coalesce(slot ->> 'day', '') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
               or coalesce(slot ->> 'id', '') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
    v_day := (slot ->> 'day')::date;
    v_network := slot ->> 'network';
    continue when v_day not between v_today + 2 and v_today + 14
               or not ((v_network = 'instagram' and s.instagram is not null)
                       or (v_network = 'linkedin' and s.linkedin is not null))
               or exists (select 1 from mkt.content_pieces p
                          where p.org_id = p_org and p.planned_on = v_day and p.status <> 'fora');
    update mkt.content_pieces
    set status = 'em_fila', planned_on = v_day, network = v_network, format = 'carrossel',
        ratio = case when v_network = 'linkedin' then '1:1' else '4:5' end, planned_rule = p_rule,
        work = 'write', work_at = now(), work_failed_at = null, updated_at = now()
    where id = (slot ->> 'id')::uuid and org_id = p_org and status = 'ideia'
    returning id into v_id;
    continue when v_id is null;
    perform private.enqueue('mkt.content_write', v_id::text, p_org);
    v := v + 1;
    v_id := null;
  end loop;
  update mkt.settings
  set plan_at = private.brasilia_start(v_today + 1) + interval '6 hours'
  where org_id = p_org;
  return v;
end
$$;
