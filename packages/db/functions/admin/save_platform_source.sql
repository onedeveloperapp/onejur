-- The operator saves a verified source of the platform (parity IA-054): its key and words read from the citation by
-- the reader of @onejur/knowledge (the command that calls this one), with its title, the passage that may be
-- transcribed, the official https address, a note, the text before a change, since when it is in force, and the module
-- it belongs to, if any. A new one, or the live one of the key changed. Audited. Returns the key.
create or replace function admin.save_platform_source(
  p_key text, p_kind text, p_issuer text, p_number text, p_article text, p_citation text, p_title text, p_quote text,
  p_quote_before text, p_source_url text, p_note text, p_in_force_from date, p_module text
) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_module text := nullif(btrim(coalesce(p_module, '')), '');
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_title, ''))) not between 3 and 300 then
    raise exception 'source_title' using errcode = '22023';
  end if;
  if coalesce(p_source_url, '') !~ '^https://[^\s]{4,}$' or char_length(p_source_url) > 500 then
    raise exception 'source_url' using errcode = '22023';
  end if;
  if v_module is not null and not exists (select 1 from ref.modules m where m.key = v_module) then
    raise exception 'model_module' using errcode = '22023';
  end if;
  insert into ref.legal_sources as s (key, kind, issuer, number, article, citation, title, quote, quote_before,
                                      source_url, note, in_force_from, module_key)
  values (p_key, p_kind, coalesce(p_issuer, ''), p_number, nullif(p_article, ''), p_citation, btrim(p_title),
          nullif(btrim(coalesce(p_quote, '')), ''), nullif(btrim(coalesce(p_quote_before, '')), ''), p_source_url,
          nullif(btrim(coalesce(p_note, '')), ''), p_in_force_from, v_module)
  on conflict (key) do update set
    kind = excluded.kind, issuer = excluded.issuer, number = excluded.number, article = excluded.article,
    citation = excluded.citation, title = excluded.title, quote = excluded.quote, quote_before = excluded.quote_before,
    source_url = excluded.source_url, note = excluded.note, in_force_from = excluded.in_force_from,
    module_key = excluded.module_key, verified_at = now(), retired_at = null, retired_reason = null,
    updated_at = now();
  perform private.record_audit('admin.platform_source_saved', null, 'platform_source', p_key, '{}'::jsonb);
  return p_key;
end
$$;
