-- OneJur's proposal of the channel of one cost of marketing, kept (parity MK-037; mkt.cost_channel_propose) in the
-- transaction that ends the job: by the firm's history, the vendors' list or the AI (p_channel one of ads, organic or
-- general; a proposal by history keeps no reason, the payee is the cost's own). A reading of the AI that gave nothing
-- (p_channel null) is one of three tries, asked again ten minutes later; after the third the choice is left to a
-- person, who is told OneJur could not read the cost. With the AI not available now (p_held: the firm's ceiling, the
-- month's quota) no try is spent, and the hourly net asks again a day later. The line "canal a confirmar" follows.
-- Answers what it did: proposed, not_read, failed, held, decided (a person or a proposal came first) or gone (no longer
-- a cost of marketing).
create or replace function worker.cost_channel_proposed(p_key text, p_channel text, p_by text, p_reason text,
  p_held boolean default false) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  k record;
  c record;
  x mkt.cost_channels;
  v_reason text;
begin
  select * into k from private.cost_key(p_key);
  if k.id is null then
    raise exception 'cost_key_invalid' using errcode = '22023';
  end if;
  if not p_held and p_channel is not null
     and (p_channel not in ('ads', 'organic', 'general') or coalesce(p_by, '') not in ('history', 'vendor', 'ai')) then
    raise exception 'cost_channel_invalid' using errcode = '22023';
  end if;
  select * into c from private.marketing_cost(k.kind, k.id);
  if c.org_id is null then
    return 'gone';
  end if;
  insert into mkt.cost_channels (org_id, bill_id, entry_id)
  values (c.org_id, case when k.kind = 'bill' then k.id end, case when k.kind = 'entry' then k.id end)
  on conflict do nothing;
  select * into x from mkt.cost_channels y
  where (k.kind = 'bill' and y.bill_id = k.id) or (k.kind = 'entry' and y.entry_id = k.id)
  for update;
  if x.channel is not null or x.proposed_channel is not null or x.ai_failed_at is not null then
    return 'decided';
  end if;
  if p_held then
    update mkt.cost_channels set ai_asked_at = now(), updated_at = now() where id = x.id;
    return 'held';
  end if;
  if p_channel is null then
    update mkt.cost_channels
    set ai_tries = least(x.ai_tries + 1, 3), ai_asked_at = now(),
        ai_failed_at = case when x.ai_tries + 1 >= 3 then now() end, updated_at = now()
    where id = x.id;
    if x.ai_tries + 1 >= 3 then
      perform private.cost_channel_attention(c.org_id);
      return 'failed';
    end if;
    perform private.enqueue('mkt.cost_channel_propose', p_key, c.org_id, '{}'::jsonb, now() + interval '10 minutes');
    return 'not_read';
  end if;
  -- The AI's sentence as a person reads it: no dash, no exclamation, one line, at most 300 characters.
  v_reason := case when p_by <> 'history' then
    nullif(left(btrim(regexp_replace(regexp_replace(regexp_replace(coalesce(p_reason, ''),
      '\s*[—–]\s*', ', ', 'g'), '!', '.', 'g'), '[[:space:][:cntrl:]]+', ' ', 'g')), 300), '') end;
  update mkt.cost_channels
  set proposed_channel = p_channel, proposed_by = p_by, proposed_reason = v_reason, proposed_at = now(),
      ai_asked_at = case when p_by = 'ai' then now() else ai_asked_at end, updated_at = now()
  where id = x.id;
  perform private.cost_channel_attention(c.org_id);
  return 'proposed';
end
$$;
