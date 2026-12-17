-- What the frame of the logged area names (docs/PLANO.md 4.6): the firm's name and the person's with their photo, the plan the firm
-- has now with where it comes from (parity ID-057), the notices of OneJur the person has not set aside (OP-027), and
-- where OneJur's own support answers (ID-069: a WhatsApp number and an e-mail, each when the operator wrote it), and how
-- many of the bell's notices are new since the person last looked (OP-036), and whether any plan is on sale, for the
-- indicator's "Ver os planos" (2026-12-17). Read
-- under the policies of whoever reads, after my_viewer wrote the firm into the transaction. A person with no firm, or
-- with the second factor due, reads no firm, no plan and no notice; a name never comes from another firm.
drop function if exists api.my_frame();
create function api.my_frame()
returns table (firm_name text, person_name text, plan_name text, plan_source text, announcements jsonb, support jsonb,
  person_photo uuid, bell_new int, plans_on_sale boolean)
language sql stable
as $$
  select (select f.name from core.firms f where f.id = (select private.firm())),
         (select p.display_name from core.profiles p where p.id = (select auth.uid())),
         (select private.plan_name(e.plan_key) from core.firm_entitlements e where e.org_id = (select private.firm())),
         (select e.source from core.firm_entitlements e where e.org_id = (select private.firm())),
         (select private.my_announcements()),
         (select s.value from ref.settings s where s.key = 'support'),
         (select f.id from core.memberships m join docs.files f on f.id = m.photo_file_id and f.state = 'stored'
          where m.user_id = (select auth.uid())),
         (select count(*)::int
          from (
            select 1 from msg.notifications n
            where n.user_id = (select auth.uid())
              and n.created_at > coalesce((select b.seen_until from msg.bell_state b
                                           where b.user_id = (select auth.uid())), '-infinity')
            limit 100
          ) new),
         case when (select private.firm()) is not null then (select private.plans_on_sale()) end
$$;
