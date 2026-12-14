-- The court asks its code at the sign-in (parity TB-097; the owner of ONE, 2026-11-20): asked of the batch's lawyer in
-- OneJur, on the bell and in what waits for them, by the app or the e-mail the court sent it to. The batch waits for it
-- under its runner's number. False when the batch is no longer this runner's.
create or replace function worker.screen_batch_code_ask(p_batch uuid, p_claim int, p_kind text) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  b filing.batches;
begin
  select * into b from filing.batches x where x.id = p_batch for update;
  if not found or b.claims <> p_claim or b.status not in ('running', 'waiting') or p_kind not in ('app', 'email') then
    return false;
  end if;
  update filing.batches set status = 'waiting', waiting_for = 'code', code_kind = p_kind, asked_at = now(),
    turn = 'lawyer', claimed_at = now()
  where id = b.id;
  perform private.attention_open('filing.batch_waits', b.org_id, 'batch', b.id::text, null, b.user_id,
    now() + interval '5 minutes', null, null, jsonb_build_object('waiting_for', 'code', 'code_kind', p_kind));
  perform private.notify(b.user_id, b.org_id, 'protocolo', 'tribunais.bell.batch_code',
    'batch_code:' || b.id::text || ':' || extract(epoch from now())::bigint::text,
    jsonb_build_object('code_kind', p_kind), '/protocolo');
  return true;
end
$$;
