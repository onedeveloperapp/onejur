-- The channel of a case as it opens (parity MK-036, MK-A13): what its own origin says of how it came (an ad, an
-- agency), unless the command gave one. A card of the Funil that becomes the case gives it its own origin after
-- (private.funnel_card_ended); a case with neither has none, which Results says "Sem origem".
create or replace function private.case_channel_default() returns trigger
language plpgsql volatile security definer set search_path = ''
as $$
begin
  new.channel := coalesce(new.channel, case new.origin when 'ads' then 'ads' when 'agency' then 'agency' end);
  return new;
end
$$;
