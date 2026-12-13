-- Which model a paper was written from (parity IA-053): the firm's own (`escritorio-<id>`) or the platform's text, kept
-- on the paper with its issue, in the job's last transaction. Only while the paper is being issued.
create or replace function worker.paper_model_used(p_paper uuid, p_model text) returns void
language sql volatile security definer set search_path = ''
as $$
  update docs.case_papers set model = p_model where id = p_paper and state = 'issuing'
$$;
