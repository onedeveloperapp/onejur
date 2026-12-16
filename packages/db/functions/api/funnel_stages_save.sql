-- Who decides for the firm saves an area's stages and the firm's own reasons (parity MK-002): the stages in their order,
-- OneJur's among them (which only change place and never leave) and the firm's with their names and the line of when a
-- card enters each (new ones made); a stage taken out with open cards says where they go (p_moves, from a stage's id to
-- another's), and every card that reached it counts as having reached where they went, or the stage before it. What
-- OneJur proposed becomes the firm's. The firm's reasons, by name, beside the platform's. Never in a support visit.
-- Returns {saved: true}, or {saved: false, stage_id, cards} when a stage taken out has open cards and no place for them.
create or replace function api.funnel_stages_save(p_area uuid, p_stages jsonb, p_moves jsonb, p_reasons jsonb)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.funnel_actor();
  a core.firm_areas;
  item jsonb;
  st mkt.funnel_stages;
  v_kept uuid[] := '{}';
  v_given uuid[];
  v_names text[] := '{}';
  v_place int := 0;
  v_name text;
  v_rule text;
  gone mkt.funnel_stages;
  v_target uuid;
  v_reason text;
  v_platform text[];
  v_count int;
begin
  if not private.decides() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select * into a from core.firm_areas x where x.id = p_area and x.org_id = firm and x.removed_at is null;
  if not found then
    raise exception 'area_not_found' using errcode = 'P0002';
  end if;
  perform private.funnel_stages_ensure(a.id);
  if not exists (select 1 from mkt.funnel_stages s where s.area_id = a.id and s.removed_at is null) then
    raise exception 'area_not_found' using errcode = 'P0002';
  end if;
  if jsonb_typeof(p_stages) is distinct from 'array' or jsonb_array_length(p_stages) not between 1 and 12 then
    raise exception 'stages_invalid' using errcode = '22023';
  end if;
  -- Before anything changes: a stage taken out with open cards needs a stage kept for them.
  select coalesce(array_agg((x ->> 'id')::uuid), '{}') into v_given
  from jsonb_array_elements(p_stages) x where coalesce(x ->> 'id', '') ~ '^[0-9a-f-]{36}$';
  for gone in select * from mkt.funnel_stages s
              where s.area_id = a.id and s.removed_at is null and not s.id = any (v_given)
              order by s.position loop
    select count(*) into v_count from mkt.funnel_cards f where f.stage_id = gone.id and f.outcome is null;
    if v_count > 0 and not coalesce(
         (case when coalesce(p_moves ->> gone.id::text, '') ~ '^[0-9a-f-]{36}$'
               then (p_moves ->> gone.id::text)::uuid end) = any (v_given), false) then
      return jsonb_build_object('saved', false, 'stage_id', gone.id, 'cards', v_count);
    end if;
  end loop;
  for item in select x from jsonb_array_elements(p_stages) x loop
    v_place := v_place + 1;
    st := null;
    if coalesce(item ->> 'id', '') ~ '^[0-9a-f-]{36}$' then
      select * into st from mkt.funnel_stages s
      where s.id = (item ->> 'id')::uuid and s.area_id = a.id and s.removed_at is null;
      if st.id is null then
        raise exception 'stages_invalid' using errcode = '22023';
      end if;
    end if;
    if st.key is not null then
      -- OneJur's stage only changes its place.
      update mkt.funnel_stages set position = v_place * 10, proposed = false where id = st.id;
      v_name := st.name;
    else
      v_name := nullif(btrim(regexp_replace(coalesce(item ->> 'name', ''), '\s+', ' ', 'g')), '');
      v_rule := nullif(btrim(regexp_replace(coalesce(item ->> 'rule', ''), '\s+', ' ', 'g')), '');
      if v_name is null or char_length(v_name) not between 2 and 40 or v_name ~ '[[:cntrl:]]' then
        raise exception 'stage_name_invalid' using errcode = '22023', detail = v_place::text;
      end if;
      if v_rule is null or char_length(v_rule) not between 8 and 300 or v_rule ~ '[[:cntrl:]]' then
        raise exception 'stage_rule_invalid' using errcode = '22023', detail = v_place::text;
      end if;
      if st.id is null then
        insert into mkt.funnel_stages (org_id, area_id, name, rule, position, created_by)
        values (firm, a.id, v_name, v_rule, v_place * 10, auth.uid())
        returning * into st;
      else
        update mkt.funnel_stages set name = v_name, rule = v_rule, position = v_place * 10, proposed = false
        where id = st.id;
      end if;
    end if;
    if lower(v_name) = any (v_names) then
      raise exception 'stage_name_twice' using errcode = '22023', detail = v_place::text;
    end if;
    v_names := v_names || lower(v_name);
    if st.id = any (v_kept) then
      raise exception 'stages_invalid' using errcode = '22023';
    end if;
    v_kept := v_kept || st.id;
  end loop;
  if exists (select 1 from mkt.funnel_stages s
             where s.area_id = a.id and s.removed_at is null and s.key is not null and not s.id = any (v_kept)) then
    raise exception 'one_stages_stay' using errcode = '22023';
  end if;
  -- A stage taken out: its open cards go where the person said, and what reached it counts where they went.
  for gone in select * from mkt.funnel_stages s
              where s.area_id = a.id and s.removed_at is null and not s.id = any (v_kept)
              order by s.position loop
    v_target := case when coalesce(p_moves ->> gone.id::text, '') ~ '^[0-9a-f-]{36}$'
                     then (p_moves ->> gone.id::text)::uuid end;
    if v_target is not null and not v_target = any (v_kept) then
      v_target := null;
    end if;
    perform private.funnel_card_moved(f.id, v_target, 'stage_removed')
    from mkt.funnel_cards f where f.stage_id = gone.id and f.outcome is null and v_target is not null;
    update mkt.funnel_cards f
    set furthest_stage_id = coalesce(v_target,
          (select s.id from mkt.funnel_stages s
           where s.area_id = a.id and s.id = any (v_kept) and s.position <= gone.position
           order by s.position desc limit 1),
          (select s.id from mkt.funnel_stages s where s.area_id = a.id and s.id = any (v_kept)
           order by s.position limit 1)),
        updated_at = now()
    where f.area_id = a.id and f.furthest_stage_id = gone.id;
    perform private.attention_close('mkt.funnel_suggestion', firm, 'funnel_card', f.id::text)
    from mkt.funnel_cards f where f.area_id = a.id and f.suggested_stage_id = gone.id;
    update mkt.funnel_cards
    set suggested_stage_id = null, suggested_excerpt = null, suggested_at = null, updated_at = now()
    where area_id = a.id and suggested_stage_id = gone.id;
    update mkt.funnel_stages set removed_at = now() where id = gone.id;
  end loop;
  update mkt.funnel_stages set proposed = false where area_id = a.id and proposed;
  -- The firm's own reasons.
  if p_reasons is not null then
    if jsonb_typeof(p_reasons) <> 'array' or jsonb_array_length(p_reasons) > 20 then
      raise exception 'reasons_invalid' using errcode = '22023';
    end if;
    select coalesce(array_agg(lower(d)), '{}') into v_platform
    from jsonb_array_elements_text(coalesce((select private.knobs()) #> '{funnel,loss_reasons}', '[]'::jsonb)) d;
    v_names := '{}';
    for v_reason in select btrim(regexp_replace(x, '\s+', ' ', 'g')) from jsonb_array_elements_text(p_reasons) x loop
      if char_length(v_reason) not between 2 and 60 or v_reason ~ '[[:cntrl:]]' then
        raise exception 'reasons_invalid' using errcode = '22023';
      end if;
      continue when lower(v_reason) = any (v_platform) or lower(v_reason) = any (v_names);
      v_names := v_names || lower(v_reason);
      update mkt.funnel_loss_reasons set name = v_reason, position = cardinality(v_names)
      where org_id = firm and removed_at is null and lower(name) = lower(v_reason);
      if not found then
        insert into mkt.funnel_loss_reasons (org_id, name, position, created_by)
        values (firm, v_reason, cardinality(v_names), auth.uid());
      end if;
    end loop;
    update mkt.funnel_loss_reasons set removed_at = now()
    where org_id = firm and removed_at is null and not lower(name) = any (v_names);
  end if;
  perform private.record_audit('mkt.funnel_stages_saved', firm, 'firm_area', a.id::text,
    jsonb_build_object('stages', cardinality(v_kept)));
  return jsonb_build_object('saved', true);
end
$$;
