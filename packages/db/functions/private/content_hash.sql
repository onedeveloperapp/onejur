-- What a lawyer approves of a piece of the Conteúdo (parity MK-045): its hook, its caption and its slides, as one
-- fingerprint. The approval keeps it, and any change after it voids the approval.
create or replace function private.content_hash(p_hook text, p_caption text, p_slides jsonb) returns text
language sql immutable set search_path = ''
as $$
  select md5(coalesce(p_hook, '') || chr(10) || coalesce(p_caption, '') || chr(10)
             || coalesce(p_slides, '[]'::jsonb)::text)
$$;
