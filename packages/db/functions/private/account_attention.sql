-- The line of attention "relato sem respostas" (cases.account_unanswered) opened or closed by the fact it says: an
-- account that waits for a sócio or an advogado to go on without the answers.
create or replace function private.account_attention(p_case uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_org uuid;
begin
  select c.org_id into v_org from cases.cases c where c.id = p_case;
  if v_org is null then
    return;
  end if;
  if private.account_unanswered(p_case) then
    perform private.attention_open('cases.account_unanswered', v_org, 'case', p_case::text, p_case);
  else
    perform private.attention_close('cases.account_unanswered', v_org, 'case', p_case::text);
  end if;
end
$$;
