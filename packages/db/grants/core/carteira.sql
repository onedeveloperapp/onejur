-- The whole portfolio (parity TR-057, TB-060): begun and read a page at a time by who decides for the firm, which the
-- functions check themselves.
grant execute on function api.portfolio_begin(), api.portfolio_page(bigint, text, int) to authenticated;
