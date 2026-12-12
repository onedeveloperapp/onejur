-- A person of the firm keeps a ready answer of the firm (parity AT-056), at aal2: a new one, or one changed by its id;
-- its shortcut is the firm's, once. Returns the answer.
create or replace function api.quick_reply_save(p_id uuid, p_shortcut text, p_body text) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  v_short text := lower(btrim(coalesce(p_shortcut, '')));
  v_body text := btrim(coalesce(p_body, ''));
  v_id uuid;
begin
  if auth.uid() is null or firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'not_in_visit' using errcode = '42501';
  end if;
  if v_short !~ '^[a-z0-9][a-z0-9_-]{1,29}$' then
    raise exception 'shortcut_invalid' using errcode = '22023';
  end if;
  if char_length(v_body) not between 1 and 4096 then
    raise exception 'reply_invalid' using errcode = '22023';
  end if;
  if exists (select 1 from msg.quick_replies q where q.org_id = firm and q.shortcut = v_short and q.id is distinct from p_id) then
    raise exception 'shortcut_taken' using errcode = '23505';
  end if;
  if p_id is null then
    insert into msg.quick_replies (org_id, shortcut, body, created_by) values (firm, v_short, v_body, auth.uid())
    returning id into v_id;
  else
    update msg.quick_replies set shortcut = v_short, body = v_body, updated_at = now()
    where id = p_id and org_id = firm returning id into v_id;
    if v_id is null then
      raise exception 'reply_not_found' using errcode = 'P0002';
    end if;
  end if;
  perform private.record_audit('msg.quick_reply_saved', firm, 'quick_reply', v_id::text,
    jsonb_build_object('new', p_id is null));
  return v_id;
end
$$;
