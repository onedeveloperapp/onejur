-- The operator's console of the trail of what was done (parity OP-021): fifty a page, newest first, read page by page
-- in the database, never the last few hundred in the browser (the defect the old 0291 fixed). Each event with its
-- action and what the action means, the entity (a person's or a firm's name when it is one, while it exists), who
-- did it (a person's name and address, or the kind of author) and
-- the firm. A search matches every word typed against the action, its meaning, the entity, the author, the firm and
-- what the event kept; one firm's trail alone when the dossier asks. 'more' says another page exists. Only the
-- operator at aal2.
create or replace function admin.audit_events(p_search text default '', p_page integer default 1, p_firm uuid default null)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  words text[] := array(
    select w from regexp_split_to_table(lower(btrim(coalesce(p_search, ''))), '\s+') w where w <> ''
  );
  page integer := greatest(coalesce(p_page, 1), 1);
  size constant integer := 50;
  answer jsonb;
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  if char_length(coalesce(p_search, '')) > 120 then
    raise exception 'search_invalid' using errcode = '22023';
  end if;
  with chosen as (
    select e.id, e.created_at, e.action, a.description, e.actor_type, e.actor_id, p.display_name as actor_name,
           lower(u.email) as actor_email, e.org_id, f.name as firm_name, e.entity_type, e.entity_id, e.metadata,
           case e.entity_type
             when 'person' then (
               select coalesce(tp.display_name, lower(tu.email)) from auth.users tu
               left join core.profiles tp on tp.id = tu.id where tu.id::text = e.entity_id)
             when 'firm' then (select tf.name from core.firms tf where tf.id::text = e.entity_id)
           end as entity_name
    from ops.audit_events e
    join ref.audit_actions a on a.action = e.action
    left join core.profiles p on p.id = e.actor_id
    left join auth.users u on u.id = e.actor_id
    left join core.firms f on f.id = e.org_id
    where (p_firm is null or e.org_id = p_firm)
      and (
        select bool_and(position(w in lower(concat_ws(' ', e.action, a.description, e.entity_type, e.entity_id,
          p.display_name, u.email, f.name, e.metadata::text))) > 0)
        from unnest(words) w
      ) is not false
    order by e.created_at desc, e.id desc
    offset (page - 1) * size limit size + 1
  )
  select jsonb_build_object(
    'page', page,
    'size', size,
    'more', (select count(*) from chosen) > size,
    'firm', (select f.name from core.firms f where f.id = p_firm),
    'rows', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', c.id, 'at', c.created_at, 'action', c.action, 'description', c.description,
        'actor_type', c.actor_type, 'actor_name', c.actor_name, 'actor_email', c.actor_email,
        'org_id', c.org_id, 'firm_name', c.firm_name, 'entity_type', c.entity_type, 'entity_id', c.entity_id,
        'entity_name', c.entity_name, 'metadata', c.metadata
      ) order by c.created_at desc, c.id desc)
      from (select * from chosen order by created_at desc, id desc limit size) c
    ), '[]'::jsonb)
  ) into answer;
  return answer;
end
$$;
