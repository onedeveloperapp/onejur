-- The modules a firm has, read under its policies by a person of the firm; written only by the operator's functions.
grant select on core.firm_modules to authenticated;
grant execute on function api.my_modules() to authenticated;
