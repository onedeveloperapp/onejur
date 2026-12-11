-- Publishes a legal text (parity OP-024, OP-049; D9): a new version of its kind, in force at once, in the place of the
-- one before. What is published is frozen; whoever uses OneJur is asked to accept it on their next page, when its kind
-- is asked. The same words as the version in force are refused. Audited, with no text in the trail.
create or replace function admin.publish_consent_term(p_key text, p_title text, p_body text) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_title text := btrim(coalesce(p_title, ''));
  v_body text := btrim(replace(coalesce(p_body, ''), E'\r\n', E'\n'));
  v_old core.consent_terms;
  v_version int;
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  perform 1 from ref.consent_kinds k where k.key = p_key for update;
  if not found then
    raise exception 'kind_not_found' using errcode = 'P0002';
  end if;
  if char_length(v_title) not between 3 and 120 then
    raise exception 'term_title_invalid' using errcode = '22023';
  end if;
  if char_length(v_body) not between 50 and 100000 then
    raise exception 'term_body_invalid' using errcode = '22023';
  end if;
  select * into v_old from core.consent_terms t where t.key = p_key and t.retired_at is null;
  if v_old.id is not null and v_old.title = v_title and v_old.body = v_body then
    raise exception 'term_unchanged' using errcode = '22023';
  end if;
  select coalesce(max(t.version), 0) + 1 into v_version from core.consent_terms t where t.key = p_key;
  update core.consent_terms t set retired_at = now() where t.id = v_old.id;
  insert into core.consent_terms (key, version, title, body, published_by)
  values (p_key, v_version, v_title, v_body, auth.uid());
  perform private.record_audit('admin.consent_term_published', null, 'consent_term', p_key,
    jsonb_build_object('version', v_version));
  return v_version;
end
$$;
