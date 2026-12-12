-- A firm's own text of a message, as a new version (parity AT-026): who manages the firm or a sócio writes it; an
-- empty text goes back to the platform's. The text is checked first (private.firm_message_problem). Returns the version.
create or replace function api.firm_message_save(p_key text, p_body text) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  v_body text := nullif(btrim(coalesce(p_body, '')), '');
  v_problem text;
  v_version int;
begin
  if not private.attendant_manager() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if not exists (select 1 from msg.platform_messages m where m.key = p_key and m.module_key is null) then
    raise exception 'message_unknown' using errcode = '22023';
  end if;
  if v_body is not null then
    v_problem := private.firm_message_problem(p_key, v_body);
    if v_problem is not null then
      raise exception '%', v_problem using errcode = '22023';
    end if;
  end if;
  perform pg_advisory_xact_lock(hashtext('firm_messages:' || firm::text || ':' || p_key));
  select coalesce(max(f.version), 0) + 1 into v_version from msg.firm_messages f where f.org_id = firm and f.key = p_key;
  insert into msg.firm_messages (org_id, key, version, body, created_by) values (firm, p_key, v_version, v_body, auth.uid());
  perform private.record_audit('msg.firm_message_saved', firm, 'message', p_key,
    jsonb_build_object('version', v_version, 'platform', v_body is null));
  return v_version;
end
$$;
