-- How a decision is taken in a firm now (parity IA-019 to IA-021): the firm's choice, or the catalog's default. A
-- decision the operator holds, or whose task the operator keeps in approval, is a person's whatever the firm chose;
-- a task's ceiling in sampled makes it at least sampled, the larger share holding. A decision the catalog does not
-- have answers no row.
create or replace function private.autonomy_mode(p_org uuid, p_decision text, out mode text, out sample_percent int)
language sql stable security definer set search_path = ''
as $$
  with x as (
    select d.held or t.ceiling = 'approval' or coalesce(f.mode, d.default_mode) = 'approval' as person,
           coalesce(f.mode, d.default_mode) = 'sampled' as firm_samples,
           coalesce(f.sample_percent, 20) as firm_percent,
           t.ceiling = 'sampled' as ceiling_samples,
           t.ceiling_percent
    from ai.autonomy_decisions d
    left join ai.firm_autonomy f on f.org_id = p_org and f.decision = d.key
    left join ai.tasks t on t.key = d.task
    where d.key = p_decision
  )
  select case when x.person then 'approval'
              when x.firm_samples or coalesce(x.ceiling_samples, false) then 'sampled'
              else 'auto' end,
         case when x.person then 100
              when x.firm_samples and coalesce(x.ceiling_samples, false) then greatest(x.firm_percent, x.ceiling_percent)
              when coalesce(x.ceiling_samples, false) then x.ceiling_percent
              when x.firm_samples then x.firm_percent
              else 0 end
  from x
$$;
