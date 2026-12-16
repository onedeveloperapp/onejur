-- Who decides for the firm sets its Conteúdo (parity MK-039): where it publishes (the Instagram's or the LinkedIn's
-- address, at least one; the YouTube's kept for when OneJur makes video), how many pieces a week (1 to 7), who approves
-- (any lawyer of the firm at the OAB, or the ones listed, each a partner or a lawyer of the firm at the OAB) and from
-- which areas (every one chosen is kept as all, so an area the firm adds later comes in too). The first save starts
-- OneJur's reading and planning at once and closes the line that asked for it. On the record, never the addresses.
-- Answers whether it was the first.
create or replace function api.content_settings_save(p_settings jsonb) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.content_actor();
  v_address text;
  v_instagram text := nullif(btrim(coalesce(p_settings ->> 'instagram', '')), '');
  v_linkedin text := nullif(btrim(coalesce(p_settings ->> 'linkedin', '')), '');
  v_youtube text := nullif(btrim(coalesce(p_settings ->> 'youtube', '')), '');
  v_per_week int;
  v_approvers text := coalesce(p_settings ->> 'approvers', 'any_lawyer');
  v_approver_ids uuid[] := '{}';
  v_area_ids uuid[];
  v_asked int;
  before mkt.settings;
begin
  if not private.decides() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_settings is null or jsonb_typeof(p_settings) <> 'object' then
    raise exception 'settings_invalid' using errcode = '22023';
  end if;
  foreach v_address in array array[v_instagram, v_linkedin, v_youtube] loop
    if v_address is not null
       and (char_length(v_address) not between 2 and 200 or v_address ~ '[[:cntrl:][:space:]]') then
      raise exception 'address_invalid' using errcode = '22023';
    end if;
  end loop;
  if v_instagram is null and v_linkedin is null then
    raise exception 'no_network' using errcode = '22023';
  end if;
  if coalesce(p_settings ->> 'per_week', '') !~ '^[1-7]$' then
    raise exception 'per_week_invalid' using errcode = '22023';
  end if;
  v_per_week := (p_settings ->> 'per_week')::int;
  if v_approvers not in ('any_lawyer', 'listed') then
    raise exception 'approvers_invalid' using errcode = '22023';
  end if;
  if v_approvers = 'listed' then
    if jsonb_typeof(p_settings -> 'approver_ids') is distinct from 'array' then
      raise exception 'approvers_invalid' using errcode = '22023';
    end if;
    select count(distinct v.value) into v_asked from jsonb_array_elements_text(p_settings -> 'approver_ids') v;
    select coalesce(array_agg(distinct m.user_id), '{}') into v_approver_ids
    from jsonb_array_elements_text(p_settings -> 'approver_ids') v
    join core.memberships m on m.user_id::text = v.value and m.org_id = firm and m.firm_function in ('socio', 'advogado')
    where exists (select 1 from core.bar_registrations b where b.user_id = m.user_id);
    if cardinality(v_approver_ids) = 0 or cardinality(v_approver_ids) <> v_asked or v_asked > 50 then
      raise exception 'approvers_invalid' using errcode = '22023';
    end if;
  end if;
  if jsonb_typeof(p_settings -> 'area_ids') = 'array' then
    select count(distinct v.value) into v_asked from jsonb_array_elements_text(p_settings -> 'area_ids') v;
    select array_agg(distinct a.id) into v_area_ids
    from jsonb_array_elements_text(p_settings -> 'area_ids') v
    join core.firm_areas a on a.id::text = v.value and a.org_id = firm and a.removed_at is null;
    if v_area_ids is null or cardinality(v_area_ids) <> v_asked or v_asked > 50 then
      raise exception 'areas_invalid' using errcode = '22023';
    end if;
    if not exists (select 1 from core.firm_areas a
                   where a.org_id = firm and a.removed_at is null and not a.id = any (v_area_ids)) then
      v_area_ids := null;
    end if;
  elsif p_settings ? 'area_ids' and jsonb_typeof(p_settings -> 'area_ids') <> 'null' then
    raise exception 'areas_invalid' using errcode = '22023';
  end if;
  select * into before from mkt.settings s where s.org_id = firm for update;
  insert into mkt.settings as s (org_id, content_since, content_off_at, instagram, linkedin, youtube, per_week,
                                 approvers, approver_ids, area_ids, plan_at, updated_by)
  values (firm, now(), null, v_instagram, v_linkedin, v_youtube, v_per_week, v_approvers, v_approver_ids, v_area_ids,
          now(), auth.uid())
  on conflict (org_id) do update set
    content_since = coalesce(s.content_since, now()), content_off_at = null, instagram = excluded.instagram,
    linkedin = excluded.linkedin, youtube = excluded.youtube, per_week = excluded.per_week,
    approvers = excluded.approvers, approver_ids = excluded.approver_ids, area_ids = excluded.area_ids,
    plan_at = now(), updated_by = auth.uid(), updated_at = now();
  perform private.record_audit('mkt.content_settings_saved', firm, 'firm', firm::text,
    jsonb_strip_nulls(jsonb_build_object('first', before.content_since is null, 'per_week', v_per_week,
      'approvers', v_approvers, 'listed', cardinality(v_approver_ids), 'areas', cardinality(v_area_ids),
      'instagram', v_instagram is not null, 'linkedin', v_linkedin is not null, 'youtube', v_youtube is not null)));
  perform private.attention_close('mkt.conteudo_ajustes', firm, 'firm', firm::text);
  perform private.content_attention(firm);
  perform private.enqueue('mkt.content_plan', firm::text, firm);
  return jsonb_build_object('first', before.content_since is null);
end
$$;
