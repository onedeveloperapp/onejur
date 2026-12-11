-- OneJur's own subscription (parity ID-048 to ID-055): its tables are read and written only through these functions.
-- The plan the firm has now is read by everyone of the firm; the rest, and every command, by who manages it (each
-- function asks).
grant execute on function api.billing_view() to authenticated;
grant execute on function api.save_billing_profile(text, text, text, text, text, text) to authenticated;
grant execute on function api.checkout_begin(text, text, text, text, text) to authenticated;
grant execute on function api.coupon_check(text) to authenticated;
grant execute on function api.checkout_started(uuid, text, text, jsonb) to authenticated;
grant execute on function api.checkout_abandon(uuid) to authenticated;
grant execute on function api.cancel_subscription(text, text) to authenticated;
grant execute on function api.undo_cancel() to authenticated;
grant execute on function api.change_plan(text) to authenticated;
-- The provider's webhook, by the app's server role once the token was checked.
grant execute on function api.billing_webhook_receive(text, text, text, text, jsonb) to app_server;
-- The work after it, by the worker alone.
grant execute on function worker.billing_event(bigint), worker.billing_settle(uuid), worker.billing_settle_ends(uuid),
  worker.billing_checkout_due(uuid), worker.billing_checkout_expire(uuid), worker.billing_coupon_due(uuid),
  worker.billing_coupon_end(uuid), worker.billing_mail_facts(uuid, uuid) to app_worker;
