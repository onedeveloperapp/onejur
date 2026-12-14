-- The lawyer's certificates (parity TB-077): said and read by the lawyer through api.
grant execute on function api.certificate_save(text, text, text, date, text[]), api.my_certificates() to authenticated;
