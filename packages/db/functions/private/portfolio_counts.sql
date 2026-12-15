-- How many rows each sheet of a firm's whole portfolio holds (parity TR-057, TB-060), by the same filters its pages
-- read (api.portfolio_page): the firm's people, cases, lawsuits, deadlines, hearings and the index of its documents
-- (a document still on its way in, with no file yet, is none), and the books' two (FI-076, counted by the books:
-- private.finance_portfolio_counts). A module's join with F13.
create or replace function private.portfolio_counts(p_org uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'clientes', (select count(*) from core.people p where p.org_id = p_org),
    'casos', (select count(*) from cases.cases c where c.org_id = p_org),
    'processos', (select count(*) from lawsuits.lawsuits l where l.org_id = p_org),
    'prazos', (select count(*) from lawsuits.deadlines d where d.org_id = p_org),
    'audiencias', (select count(*) from lawsuits.hearings h where h.org_id = p_org),
    'documentos', (select count(*) from docs.case_documents d where d.org_id = p_org and d.state <> 'sending')
  ) || private.finance_portfolio_counts(p_org)
$$;
