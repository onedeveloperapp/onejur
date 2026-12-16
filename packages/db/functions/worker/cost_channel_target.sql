-- What OneJur reads to propose the channel of one cost of marketing (parity MK-037; mkt.cost_channel_propose), by the
-- key of its work: who charged and the description, and the proposal the firm's own history or the vendors' list
-- already gives, in this order: the channel a person confirmed last for another cost of the same payee (the names read
-- by private.marketing_plain), then the vendor whose words are whole words of who charged and of the description, the
-- longest first. The AI reads only when neither gives one. Null when the cost is no longer one, or already has a
-- channel or a proposal, or was left to a person. Only the worker.
create or replace function worker.cost_channel_target(p_key text) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  k record;
  c record;
  x mkt.cost_channels;
  v_plain text;
  v_history text;
  v ref.marketing_vendors;
begin
  select * into k from private.cost_key(p_key);
  if k.id is null then
    return null;
  end if;
  select * into c from private.marketing_cost(k.kind, k.id);
  if c.org_id is null then
    return null;
  end if;
  select * into x from mkt.cost_channels y
  where (k.kind = 'bill' and y.bill_id = k.id) or (k.kind = 'entry' and y.entry_id = k.id);
  if x.id is not null and (x.channel is not null or x.proposed_channel is not null or x.ai_failed_at is not null) then
    return null;
  end if;
  v_plain := private.marketing_plain(c.payee);
  if v_plain <> '' then
    select y.channel into v_history
    from mkt.cost_channels y
    left join fin.bills b on b.id = y.bill_id
    left join fin.entries e on e.id = y.entry_id
    where y.org_id = c.org_id and y.channel is not null and y.id is distinct from x.id
      and private.marketing_plain(coalesce(b.counterparty, e.counterparty)) = v_plain
    order by y.confirmed_at desc, y.id
    limit 1;
  end if;
  if v_history is null then
    select * into v from ref.marketing_vendors w
    where position(' ' || w.pattern || ' ' in
                   ' ' || private.marketing_plain(coalesce(c.payee, '') || ' ' || coalesce(c.description, '')) || ' ') > 0
    order by char_length(w.pattern) desc, w.pattern
    limit 1;
  end if;
  return jsonb_build_object(
    'org_id', c.org_id,
    'kind', k.kind,
    'id', k.id,
    'payee', c.payee,
    'description', c.description,
    'tries', coalesce(x.ai_tries, 0),
    'rule', case
      when v_history is not null then jsonb_build_object('channel', v_history, 'by', 'history')
      when v.pattern is not null then jsonb_build_object('channel', v.channel, 'by', 'vendor', 'reason', v.name)
    end);
end
$$;
