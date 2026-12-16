-- A person gives the channel of one cost of marketing (parity MK-037, MK-038): Anúncio, Procura direta or Geral, never
-- a referral nor a client who came back, which take no cost (Estatuto da Advocacia, art. 34, IV). Who enters in the
-- books, at aal2, never in a support visit (private.finance_guard); the books need not be open. Changing a channel
-- given before is the same act. Audited with what OneJur had proposed; the line "canal a confirmar" follows. Answers
-- the channel given.
create or replace function api.marketing_cost_channel_set(p_kind text, p_id uuid, p_channel text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.finance_guard('operate', false);
  c record;
  x mkt.cost_channels;
begin
  if p_kind is null or p_kind not in ('bill', 'entry') or p_channel is null
     or p_channel not in ('ads', 'organic', 'general') then
    raise exception 'invalid_data' using errcode = '22023';
  end if;
  select * into c from private.marketing_cost(p_kind, p_id);
  if c.org_id is distinct from firm then
    raise exception 'cost_not_found' using errcode = 'P0002';
  end if;
  insert into mkt.cost_channels (org_id, bill_id, entry_id)
  values (firm, case when p_kind = 'bill' then p_id end, case when p_kind = 'entry' then p_id end)
  on conflict do nothing;
  select * into x from mkt.cost_channels y
  where (p_kind = 'bill' and y.bill_id = p_id) or (p_kind = 'entry' and y.entry_id = p_id)
  for update;
  update mkt.cost_channels
  set channel = p_channel, confirmed_by = auth.uid(), confirmed_at = now(), updated_at = now()
  where id = x.id;
  perform private.record_audit('mkt.cost_channel_set', firm,
    case p_kind when 'bill' then 'fin_bill' else 'fin_entry' end, p_id::text,
    jsonb_strip_nulls(jsonb_build_object('before', x.channel, 'after', p_channel, 'proposed', x.proposed_channel,
                                         'proposed_by', x.proposed_by)));
  perform private.cost_channel_attention(firm);
  return p_channel;
end
$$;
