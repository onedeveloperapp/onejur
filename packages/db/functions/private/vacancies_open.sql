-- The firm's open vacancies, for the attendance's turn (parity TR-072): who writes about a vacancy goes to its
-- selection, never to the funnel of clients, and with several open and none named OneJur asks which. The title is what
-- the firm published on the vacancy's page. Called by the worker's turn, which receives the firm.
create or replace function private.vacancies_open(p_org uuid)
returns table (id uuid, title text)
language sql stable security definer set search_path = ''
as $$
  select v.id, v.title from work.vacancies v
  where v.org_id = p_org and v.status = 'open'
  order by v.opened_at, v.id
$$;
