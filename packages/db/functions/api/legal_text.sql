-- A legal text in force, by its key (parity OP-024): public words, read by anyone. A kind with no text published yet
-- answers its name with nothing else, so its page says so; a key that names no kind answers no row.
create or replace function api.legal_text(p_key text)
returns table (key text, name text, version int, title text, body text, published_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select k.key, k.name, t.version, t.title, t.body, t.published_at
  from ref.consent_kinds k
  left join core.consent_terms t on t.key = k.key and t.retired_at is null
  where k.key = p_key
$$;
