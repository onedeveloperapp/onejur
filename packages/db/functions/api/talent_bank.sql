-- The firm's talent bank, for who manages the selection (parity TR-071): who agreed to stay in it and has not left,
-- whose vacancy closed (or who has none now), the newest agreement first, with the vacancy they came from; a person
-- of the bank goes to a new vacancy by "Adicionar candidato" (api.candidate_add, source banco). Empty to anybody else.
drop function if exists api.talent_bank();
create function api.talent_bank()
returns table (
  id uuid,
  name text,
  agreed_at timestamptz,
  vacancy_title text,
  resume boolean
)
language sql stable
as $$
  select c.id, c.name, c.bank_agreed_at, v.title, c.resume_file_id is not null
  from work.candidates c
  left join work.vacancies v on v.id = c.vacancy_id
  where (select private.manages_hiring())
    and c.bank_agreed_at is not null and c.bank_left_at is null
    and (c.vacancy_id is null or v.status = 'closed')
  order by c.bank_agreed_at desc, c.id
$$;
