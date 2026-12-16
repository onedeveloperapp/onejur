-- Confirms as OneJur proposed (parity MK-037) the costs of marketing named, 1 to 200 rows of mkt.cost_channels of the
-- firm: each that has a proposal and no channel yet, while it is still a cost of marketing, takes the channel OneJur
-- proposed, with one event of the trail each. The guard of api.marketing_cost_channel_set. Answers how many it
-- confirmed.
create or replace function api.marketing_cost_channels_confirm(p_rows uuid[]) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.finance_guard('operate', false);
  x mkt.cost_channels;
  n int := 0;
begin
  if p_rows is null or cardinality(p_rows) not between 1 and 200 then
    raise exception 'invalid_data' using errcode = '22023';
  end if;
  for x in
    select y.* from mkt.cost_channels y
    where y.org_id = firm and y.id = any (p_rows) and y.channel is null and y.proposed_channel is not null
    order by y.id
    for update
  loop
    continue when not exists (
      select 1 from private.marketing_cost(case when x.bill_id is not null then 'bill' else 'entry' end,
                                           coalesce(x.bill_id, x.entry_id)));
    update mkt.cost_channels
    set channel = x.proposed_channel, confirmed_by = auth.uid(), confirmed_at = now(), updated_at = now()
    where id = x.id;
    perform private.record_audit('mkt.cost_channel_set', firm,
      case when x.bill_id is not null then 'fin_bill' else 'fin_entry' end, coalesce(x.bill_id, x.entry_id)::text,
      jsonb_build_object('after', x.proposed_channel, 'proposed', x.proposed_channel, 'proposed_by', x.proposed_by,
                         'as_proposed', true));
    n := n + 1;
  end loop;
  perform private.cost_channel_attention(firm);
  return n;
end
$$;
