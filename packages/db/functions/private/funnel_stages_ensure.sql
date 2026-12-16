-- The stages an area needs (parity MK-002), called in the transaction of the command that saves the area or publishes
-- its script: an area with a published script has OneJur's four, each once (a script published takes the place of
-- what OneJur proposed and nobody saved, where no open card stands); any other area of the firm's own has Novo contato,
-- with the three stages OneJur proposes while it has none at all. An area of a module gets none: its board comes with
-- the module (F13). Returns how many stages it wrote.
create or replace function private.funnel_stages_ensure(p_area uuid) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  a core.firm_areas;
  k record;
  v_made int := 0;
begin
  select * into a from core.firm_areas x where x.id = p_area for update;
  if not found or a.removed_at is not null
     or exists (select 1 from ref.law_areas l where l.key = a.law_area and l.module_key is not null) then
    return 0;
  end if;
  if exists (select 1 from core.area_scripts s where s.area_id = a.id and s.status = 'published') then
    update mkt.funnel_stages s set removed_at = now()
    where s.area_id = a.id and s.proposed and s.removed_at is null
      and not exists (select 1 from mkt.funnel_cards f where f.stage_id = s.id and f.outcome is null);
    for k in select * from (values ('novo_contato', 'Novo contato', 10), ('triagem', 'Triagem', 20),
                                   ('com_pessoa', 'Com uma pessoa', 30), ('proposta', 'Proposta', 40)) v (key, name, position)
    loop
      continue when exists (select 1 from mkt.funnel_stages s
                            where s.area_id = a.id and s.key = k.key and s.removed_at is null);
      -- Novo contato goes first; the others after OneJur's stages the area already has.
      insert into mkt.funnel_stages (org_id, area_id, key, name, position)
      values (a.org_id, a.id, k.key, k.name,
              case when k.key = 'novo_contato'
                   then least(k.position, coalesce((select min(s.position) from mkt.funnel_stages s
                                                    where s.area_id = a.id and s.removed_at is null), 20) - 10)
                   else greatest(k.position, coalesce((select max(s.position) from mkt.funnel_stages s
                                                       where s.area_id = a.id and s.removed_at is null
                                                         and s.key is not null), 0) + 10) end);
      v_made := v_made + 1;
    end loop;
  elsif not exists (select 1 from mkt.funnel_stages s where s.area_id = a.id) then
    insert into mkt.funnel_stages (org_id, area_id, key, name, rule, position, proposed) values
      (a.org_id, a.id, 'novo_contato', 'Novo contato', null, 10, false),
      (a.org_id, a.id, null, 'Qualificação', 'O assunto é da área e a pessoa contou o que aconteceu.', 20, true),
      (a.org_id, a.id, null, 'Reunião marcada', 'A pessoa marcou dia e hora para falar com um advogado.', 30, true),
      (a.org_id, a.id, null, 'Proposta enviada', 'O escritório mandou a proposta de honorários.', 40, true);
    v_made := 4;
  elsif not exists (select 1 from mkt.funnel_stages s
                    where s.area_id = a.id and s.key = 'novo_contato' and s.removed_at is null) then
    insert into mkt.funnel_stages (org_id, area_id, key, name, position)
    values (a.org_id, a.id, 'novo_contato', 'Novo contato',
            coalesce((select min(s.position) from mkt.funnel_stages s
                      where s.area_id = a.id and s.removed_at is null), 20) - 10);
    v_made := 1;
  end if;
  return v_made;
end
$$;
