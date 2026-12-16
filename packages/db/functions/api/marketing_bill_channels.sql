-- The channel of marketing of the bills a page of the books shows (parity MK-038, FI-084), read apart from the bills so
-- a failure leaves them as they were: for each that is a cost of marketing, what OneJur proposed (or that it is still
-- proposing, or could not read the bill), and the channel a person gave, with who and when. At most 200 bills. For who
-- reads the books; null for anybody else.
create or replace function api.marketing_bill_channels(p_bills uuid[]) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
begin
  if auth.uid() is null or firm is null or not private.finance_reads() then
    return null;
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'bill', u.id,
             'proposed', x.proposed_channel,
             'proposed_by', x.proposed_by,
             'reason', x.proposed_reason,
             'failed', x.ai_failed_at is not null,
             'channel', x.channel,
             'who', p.display_name,
             'at', x.confirmed_at) order by u.id)
    from (select distinct b.id from unnest(p_bills[1:200]) b(id)) u
    cross join lateral private.marketing_cost('bill', u.id) c
    left join mkt.cost_channels x on x.bill_id = u.id
    left join core.profiles p on p.id = x.confirmed_by
    where c.org_id = firm), '[]'::jsonb);
end
$$;
