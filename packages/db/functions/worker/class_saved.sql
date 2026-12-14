-- OneJur's proposal of a lawsuit's class and subject (parity TB-019): kept as OneJur's, waiting for a lawyer to confirm.
create or replace function worker.class_saved(p_lawsuit uuid, p_class text, p_subject text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  l lawsuits.lawsuits;
begin
  select * into l from lawsuits.lawsuits x where x.id = p_lawsuit and x.class_name is null
    and x.class_confirmed_at is null for update;
  if not found or char_length(btrim(coalesce(p_class, ''))) not between 3 and 80
     or char_length(btrim(coalesce(p_subject, ''))) not between 3 and 300 then
    return 'not_due';
  end if;
  update lawsuits.lawsuits set class_name = btrim(p_class), subject = coalesce(subject, btrim(p_subject)),
    class_by = 'platform' where id = l.id;
  perform private.record_work('lawsuits.class_proposed', l.org_id, l.case_id, 'lawsuit', l.id::text);
  perform private.attention_open('lawsuits.class_confirm', l.org_id, 'lawsuit', l.id::text, l.case_id);
  return 'proposed';
end
$$;
