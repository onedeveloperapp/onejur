-- The firm's fee contract read again when its model comes, changes or leaves (parity FI-042).
drop trigger if exists models_fee_reading on docs.models;
create trigger models_fee_reading after insert or delete or update of body, document, is_default, area_id, module_key
  on docs.models for each row execute function private.models_fee_reading();
