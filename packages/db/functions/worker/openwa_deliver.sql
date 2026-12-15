-- What a session of the platform's OpenWA delivers, applied for the worker (the user, 2026-12-15): the worker's door
-- (apps/web/src/infra/worker/openwa-ingress.ts) checked the signature over the raw body and read it
-- (@onejur/whatsapp parseOpenWaDelivery); the same rules as the official API's deliveries (api.whatsapp_deliver), which
-- touch only numbers of WhatsApp Web. Returns how many events it applied.
create or replace function worker.openwa_deliver(p_events jsonb) returns int
language sql volatile security definer set search_path = ''
as $$
  select api.whatsapp_deliver('openwa', p_events)
$$;
