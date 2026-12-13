-- A sócio or an advogado saves a model of the firm's library (parity IA-053), at aal2 and never in a support visit:
-- a new one (from scratch or a copy of a platform's, p_from_platform) or one of the firm's changed, through
-- private.model_write, which keeps the form, the limits and one default per use. Returns the model.
create or replace function api.model_save(
  p_id uuid, p_name text, p_document text, p_proceeding_kind text, p_piece_kind text, p_area uuid, p_module text,
  p_problem text, p_body text, p_default boolean, p_from_platform uuid
) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
begin
  if auth.uid() is null or firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'not_in_visit' using errcode = '42501';
  end if;
  if private.firm_function() is null or private.firm_function() not in ('socio', 'advogado') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return private.model_write(firm, auth.uid(), p_id, p_name, p_document, p_proceeding_kind, p_piece_kind, p_area,
                             p_module, p_problem, p_body, p_default, p_from_platform, false);
end
$$;
