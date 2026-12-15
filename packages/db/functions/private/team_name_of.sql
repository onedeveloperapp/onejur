-- The name the Time keeps of an account (parity TR-059): the name the person gave, else their address before the @,
-- else a word that says it is a person of the team.
create or replace function private.team_name_of(p_display text, p_email text) returns text
language sql immutable set search_path = ''
as $$
  select btrim(left(coalesce(
    case when char_length(btrim(regexp_replace(coalesce(p_display, ''), '\s+', ' ', 'g'))) >= 2
              and coalesce(p_display, '') !~ '[[:cntrl:]]'
         then btrim(regexp_replace(p_display, '\s+', ' ', 'g')) end,
    case when char_length(split_part(coalesce(p_email, ''), '@', 1)) >= 2
              and split_part(coalesce(p_email, ''), '@', 1) !~ '[[:cntrl:]]'
         then split_part(p_email, '@', 1) end,
    'Pessoa da equipe'), 120))
$$;
