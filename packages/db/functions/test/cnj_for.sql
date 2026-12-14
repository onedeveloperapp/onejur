-- A lawsuit's number the test court gives (parity TB-105): of the year 2099, which no real lawsuit carries, of the
-- lawsuit's court, the sequence the test court keeps, and its check digits (Resolução CNJ 65/2008, Annex VIII).
create or replace function test.cnj_for(p_court text, p_seq bigint) returns text
language plpgsql stable security definer set search_path = ''
as $$
declare
  r ref.courts;
  v_seq text := lpad((p_seq % 10000000)::text, 7, '0');
  v_tail text;
  v_dd int;
begin
  select * into r from ref.courts c where c.acronym = p_court;
  v_tail := '2099' || r.cnj_segment || r.cnj_code || '0001';
  v_dd := 98 - ((v_seq || v_tail)::numeric * 100 % 97)::int;
  return v_seq || lpad(v_dd::text, 2, '0') || v_tail;
end
$$;
