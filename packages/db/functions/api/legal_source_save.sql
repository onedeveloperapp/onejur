-- A sócio or an advogado saves a verified source of the firm (parity IA-051), at aal2 and never in a support visit:
-- the key, the kind and the words were read from the citation the lawyer typed by the citation reader of
-- @onejur/knowledge (the command that calls this one), so an entry and the citations of a piece meet on the same key;
-- with its title, the passage that may be transcribed, the official https address where it was checked, a note, the
-- text before a change and since when it is in force, with who checked it and when. A new one, or one of the same id
-- changed; never a second live one of the same key. Returns the entry.
create or replace function api.legal_source_save(
  p_id uuid, p_key text, p_kind text, p_issuer text, p_number text, p_article text, p_citation text, p_title text,
  p_quote text, p_quote_before text, p_source_url text, p_note text, p_in_force_from date
) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  v_id uuid;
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
  if char_length(btrim(coalesce(p_title, ''))) not between 3 and 300 then
    raise exception 'source_title' using errcode = '22023';
  end if;
  if coalesce(p_source_url, '') !~ '^https://[^\s]{4,}$' or char_length(p_source_url) > 500 then
    raise exception 'source_url' using errcode = '22023';
  end if;
  if exists (select 1 from docs.legal_sources s where s.org_id = firm and s.key = p_key and s.retired_at is null
             and s.id is distinct from p_id) then
    raise exception 'source_exists' using errcode = '22023';
  end if;
  if p_id is null then
    insert into docs.legal_sources (org_id, key, kind, issuer, number, article, citation, title, quote, quote_before,
                                    source_url, note, in_force_from, verified_by)
    values (firm, p_key, p_kind, coalesce(p_issuer, ''), p_number, nullif(p_article, ''), p_citation, btrim(p_title),
            nullif(btrim(coalesce(p_quote, '')), ''), nullif(btrim(coalesce(p_quote_before, '')), ''), p_source_url,
            nullif(btrim(coalesce(p_note, '')), ''), p_in_force_from, auth.uid())
    returning id into v_id;
  else
    update docs.legal_sources
    set key = p_key, kind = p_kind, issuer = coalesce(p_issuer, ''), number = p_number, article = nullif(p_article, ''),
        citation = p_citation, title = btrim(p_title), quote = nullif(btrim(coalesce(p_quote, '')), ''),
        quote_before = nullif(btrim(coalesce(p_quote_before, '')), ''), source_url = p_source_url,
        note = nullif(btrim(coalesce(p_note, '')), ''), in_force_from = p_in_force_from, verified_by = auth.uid(),
        verified_at = now(), updated_at = now()
    where id = p_id and org_id = firm and retired_at is null
    returning id into v_id;
    if v_id is null then
      raise exception 'source_not_found' using errcode = 'P0002';
    end if;
  end if;
  perform private.record_audit('docs.legal_source_saved', firm, 'legal_source', v_id::text,
    jsonb_build_object('key', p_key, 'new', p_id is null));
  return v_id;
end
$$;
