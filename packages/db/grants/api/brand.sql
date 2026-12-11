-- The firm's brand (parity ID-032): every person of the firm reads it; who manages the firm account gives the logo and
-- chooses the colour.
grant select on core.firm_brands to authenticated;
grant execute on function api.set_firm_logo(uuid, text) to authenticated;
grant execute on function api.set_firm_color(text) to authenticated;
grant execute on function api.firm_brand_view() to authenticated;
