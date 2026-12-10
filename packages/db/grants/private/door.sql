-- The helpers of the door the definers call; the policies call none of them.
grant execute on function private.is_operator() to authenticated, operator;
grant execute on function private.operator_ok() to authenticated, operator;
