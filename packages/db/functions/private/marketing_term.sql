-- The firm's marketing term (parity MK-030): the version in force of the legal text marketing-escritorio, as the
-- operator published it (D9; its words go to the curator, D23), and whether the firm accepted that version, with who
-- and when. A new version is accepted again; with no text published yet, `published` is false and no segment is made.
create or replace function private.marketing_term(p_firm uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'published', t.id is not null,
    'id', t.id,
    'version', t.version,
    'title', t.title,
    'body', t.body,
    'publishedAt', t.published_at,
    'accepted', a.id is not null,
    'acceptedAt', a.accepted_at,
    'acceptedBy', p.display_name,
    -- A version accepted before the one in force: the firm accepted once, and is asked again.
    'acceptedBefore', exists (select 1 from core.firm_term_acceptances b
                              join core.consent_terms o on o.id = b.term_id and o.key = 'marketing-escritorio'
                              where b.org_id = p_firm))
  from (select 1) one
  left join core.consent_terms t on t.key = 'marketing-escritorio' and t.retired_at is null
  left join core.firm_term_acceptances a on a.term_id = t.id and a.org_id = p_firm
  left join core.profiles p on p.id = a.accepted_by
$$;
