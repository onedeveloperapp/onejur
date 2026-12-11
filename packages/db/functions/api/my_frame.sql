-- What the frame of the logged area names (docs/PLANO.md 4.6): the firm's name and the person's, the plan the firm
-- has now with where it comes from (parity ID-057), the notices of OneJur the person has not set aside (OP-027), and
-- where OneJur's own support answers (ID-069: a WhatsApp number and an e-mail, each when the operator wrote it). Read
-- under the policies of whoever reads, after my_viewer wrote the firm into the transaction. A person with no firm, or
-- with the second factor due, reads no firm, no plan and no notice; a name never comes from another firm.
drop function if exists api.my_frame();
create function api.my_frame()
returns table (firm_name text, person_name text, plan_name text, plan_source text, announcements jsonb, support jsonb)
language sql stable
as $$
  select (select f.name from core.firms f where f.id = (select private.firm())),
         (select p.display_name from core.profiles p where p.id = (select auth.uid())),
         (select private.plan_name(e.plan_key) from core.firm_entitlements e where e.org_id = (select private.firm())),
         (select e.source from core.firm_entitlements e where e.org_id = (select private.firm())),
         (select private.my_announcements()),
         (select s.value from ref.settings s where s.key = 'support')
$$;
