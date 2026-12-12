-- The client answers in the conversation that they do not have the document OneJur asked (parity CA-037, AT-040):
-- only one the client may not have, still owed or refused, and only an answer that says so ("não tenho", "nao possuo").
-- The case goes on without it, as when the client says so on their link, and OneJur asks the next. Returns whether the
-- answer was that, so the turn does not answer it too.
create or replace function private.paper_not_have(p_conversation uuid, p_body text) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  n cases.needs;
  v_actor text := current_setting('app.actor', true);
begin
  if lower(btrim(coalesce(p_body, ''))) !~ '^(n[aã]o|n)\s+(tenho|possuo)([^a-zà-ú]|$)' then
    return false;
  end if;
  select x.* into n from msg.conversation_flow w join cases.needs x on x.id = w.paper_asked
  where w.conversation_id = p_conversation and not x.essential and x.state in ('owed', 'refused')
  for update of x;
  if not found then
    return false;
  end if;
  update cases.needs set state = 'not_have', reason = null, state_since = now() where id = n.id;
  perform set_config('app.actor', 'client', true);
  perform private.record_audit('cases.need_not_have', n.org_id, 'need', n.id::text,
                               jsonb_build_object('kind', n.kind, 'by', 'whatsapp'));
  perform set_config('app.actor', coalesce(v_actor, ''), true);
  update msg.conversation_flow set paper_asked = null, paper_asked_at = null, updated_at = now()
  where conversation_id = p_conversation;
  perform private.enqueue('cases.state', n.case_id::text, n.org_id);
  perform private.enqueue('msg.paper_ask', p_conversation::text, n.org_id, jsonb_build_object('not_have', n.id),
                          now() + interval '2 seconds');
  return true;
end
$$;
