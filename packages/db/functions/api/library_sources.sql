-- The firm's library of verified sources (parity IA-051, IA-054, IA-059; docs/PLANO.md F5), for a person of the firm at
-- aal2, in one read: the firm's own, live and retired, with who checked each and when; and the platform's, general
-- first: a module's only when the person chose that module (p_module) and the firm has it (2026-12-05); and whether
-- the reader may write (a sócio or an advogado, never in a support visit). Null for no firm.
create or replace function api.library_sources(p_module text default null) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'can_write', private.firm_function() in ('socio', 'advogado') and current_setting('app.visit', true) is distinct from 'on',
    'sources', coalesce((select jsonb_agg(x.v order by x.retired, x.kind, x.issuer, x.num, x.art, x.citation) from (
        -- In the order a lawyer looks one up: by kind and issuer, then the number and the article as numbers.
        select s.retired_at is not null as retired, s.citation, s.kind, s.issuer,
               nullif(regexp_replace(split_part(s.number, '/', 1), '[^0-9]', '', 'g'), '')::numeric as num,
               nullif(regexp_replace(coalesce(s.article, ''), '[^0-9]', '', 'g'), '')::numeric as art,
               jsonb_build_object('id', s.id, 'key', s.key, 'kind', s.kind, 'citation', s.citation, 'title', s.title,
                                  'quote', s.quote, 'quote_before', s.quote_before, 'source_url', s.source_url,
                                  'note', s.note, 'in_force_from', s.in_force_from, 'verified_at', s.verified_at,
                                  'verified_by', (select p.display_name from core.profiles p where p.id = s.verified_by),
                                  'retired_at', s.retired_at, 'retired_reason', s.retired_reason, 'platform', false) as v
        from docs.legal_sources s where s.org_id = me.org_id
        union all
        select r.retired_at is not null, r.citation, r.kind, r.issuer,
               nullif(regexp_replace(split_part(r.number, '/', 1), '[^0-9]', '', 'g'), '')::numeric,
               nullif(regexp_replace(coalesce(r.article, ''), '[^0-9]', '', 'g'), '')::numeric,
               jsonb_build_object('id', null, 'key', r.key, 'kind', r.kind, 'citation', r.citation, 'title', r.title,
                                  'quote', r.quote, 'quote_before', r.quote_before, 'source_url', r.source_url,
                                  'note', r.note, 'in_force_from', r.in_force_from, 'verified_at', r.verified_at,
                                  'verified_by', null, 'retired_at', r.retired_at, 'retired_reason', r.retired_reason,
                                  'platform', true)
        from ref.legal_sources r
        where r.retired_at is null
          and (r.module_key is null
               or (r.module_key = p_module
                   and exists (select 1 from core.firm_modules fm where fm.org_id = me.org_id and fm.module_key = p_module)))
      ) x), '[]'::jsonb))
  from core.memberships me
  where me.user_id = auth.uid() and me.org_id = private.firm() and private.aal_ok()
$$;
