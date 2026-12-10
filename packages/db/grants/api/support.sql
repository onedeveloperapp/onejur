-- The support's access, read by everyone of the firm and changed by who manages it or decides for it (parity OP-018).
grant execute on function api.grant_support_access(integer, text) to authenticated;
grant execute on function api.end_support_access() to authenticated;
grant execute on function api.support_access() to authenticated;
-- The end of an access and of a visit at their kept instant, by the worker alone.
grant execute on function worker.support_access_lapse(uuid), worker.support_visit_lapse(uuid) to app_worker;
-- The support's request (OP-019): the operator asks; who decides for the firm answers "not now"; the worker sends it.
grant execute on function admin.request_support_access(uuid, text) to operator;
grant execute on function api.decline_support_request() to authenticated;
grant execute on function worker.support_request_send(uuid), worker.support_request_email(uuid, uuid) to app_worker;
