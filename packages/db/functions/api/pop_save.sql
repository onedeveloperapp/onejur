-- Who decides for the firm, or the controladoria, writes a POP (parity TR-032, TR-033): a new one, or a change of one,
-- which never changes the tasks it already made. A deadline's POP names its acts, and an act has one POP in force; a
-- case opened, an admission and an exit have one each. A POP that started from the firm's written procedure (p_reading)
-- is OneJur's reading confirmed by the person, on the record of what OneJur did. Returns the POP.
create or replace function api.pop_save(
  p_pop uuid, p_name text, p_trigger text, p_acts text[], p_steps jsonb, p_reading uuid
) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.pop_writer();
  v_name text := nullif(btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g')), '');
  v_acts text[] := coalesce((select array_agg(distinct a order by a) from unnest(coalesce(p_acts, '{}')) a
                             where nullif(btrim(a), '') is not null), '{}');
  v_problem text;
  p work.pops;
  v_id uuid;
begin
  if v_name is null or char_length(v_name) not between 2 and 80 or v_name ~ '[[:cntrl:]]' then
    raise exception 'name' using errcode = '22023';
  end if;
  if coalesce(p_trigger, '') not in ('deadline', 'case_opened', 'admission', 'exit', 'manual') then
    raise exception 'trigger' using errcode = '22023';
  end if;
  if p_trigger = 'deadline' then
    if cardinality(v_acts) not between 1 and 40
       or exists (select 1 from unnest(v_acts) a where not exists (select 1 from ref.deadline_acts d where d.slug = a)) then
      raise exception 'acts' using errcode = '22023';
    end if;
  else
    v_acts := '{}';
  end if;
  v_problem := private.pop_steps_ok(firm, p_trigger, p_steps);
  if v_problem is not null then
    raise exception '%', 'step_' || v_problem using errcode = '22023';
  end if;
  if p_pop is not null then
    select * into p from work.pops x where x.id = p_pop and x.org_id = firm and x.archived_at is null for update;
    if not found then
      raise exception 'pop_not_found' using errcode = 'P0002';
    end if;
  end if;
  if exists (
    select 1 from work.pops x
    where x.org_id = firm and x.archived_at is null and x.id is distinct from p_pop
      and ((p_trigger = 'deadline' and x.trigger = 'deadline' and x.acts && v_acts)
           or (p_trigger in ('case_opened', 'admission', 'exit') and x.trigger = p_trigger))) then
    raise exception 'pop_in_force' using errcode = '22023';
  end if;
  if p.id is null then
    insert into work.pops (org_id, name, trigger, acts, steps, created_by, updated_by)
    values (firm, v_name, p_trigger, v_acts, p_steps, auth.uid(), auth.uid())
    returning id into v_id;
  else
    update work.pops set name = v_name, trigger = p_trigger, acts = v_acts, steps = p_steps, updated_by = auth.uid(),
      updated_at = now()
    where id = p.id;
    v_id := p.id;
  end if;
  if p_reading is not null and exists (
    select 1 from ai.document_reads r where r.id = p_reading and r.org_id = firm and r.reading = 'pop') then
    perform private.record_work('work.pop_read', firm, null, 'pop', v_id::text, true);
  end if;
  perform private.record_audit('work.pop_saved', firm, 'pop', v_id::text,
    jsonb_build_object('trigger', p_trigger, 'steps', jsonb_array_length(p_steps), 'new', p.id is null,
                       'read', p_reading is not null));
  return v_id;
end
$$;
