-- OneJur's own WhatsApp (the user, 2026-12-15): only the role operator, which the server takes at aal2, reads it, links
-- it by QR and cuts it.
grant execute on function
  admin.platform_whatsapp(),
  admin.platform_link_begin(),
  admin.platform_link_cancel(uuid),
  admin.platform_number_disconnect()
to operator;
