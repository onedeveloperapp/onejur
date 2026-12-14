-- One step of the test court on a lawsuit it holds (parity TB-105): it is written as the court writes it, a publication
-- of the DJEN addressed to the lawsuit's lawyers, kept as the capture keeps one and read by OneJur as any other. The
-- steps follow a small-claims court: the distribution; a hearing ten minutes ahead, held only after its time; a
-- manifestation; a sentence (granted, in part or denied) or a settlement, once; the defendant's appeal; the judgment
-- final; the release of the money; the archive. Each once; what a step needs is checked here. Returns the step done.
create or replace function test.court_step(p_token text, p_lawsuit uuid, p_step text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := test.court_firm(p_token);
  l lawsuits.lawsuits;
  t test.court_lawsuits;
  v_judged boolean;
  v_body text;
  v_kind text := 'Intimação';
  v_doc text;
  v_at timestamptz;
  v_lawyer uuid;
  v_id uuid;
begin
  if firm is null then
    raise exception 'link_invalid' using errcode = '42501';
  end if;
  select * into l from lawsuits.lawsuits x where x.id = p_lawsuit and x.org_id = firm and x.status = 'filed';
  if not found or not exists (select 1 from cases.cases c where c.id = l.case_id and c.is_test) then
    raise exception 'not_filed' using errcode = 'P0002';
  end if;
  insert into test.court_lawsuits (lawsuit_id, org_id) values (l.id, firm) on conflict do nothing;
  select * into t from test.court_lawsuits x where x.lawsuit_id = l.id for update;
  v_judged := t.done && array['sentenca', 'sentenca_parcial', 'sentenca_improcedente', 'acordo'];
  if p_step = any (t.done) then
    raise exception 'already' using errcode = '22023';
  end if;
  if 'arquivamento' = any (t.done) then
    raise exception 'archived' using errcode = '22023';
  end if;
  if p_step in ('audiencia', 'manifestacao', 'sentenca', 'sentenca_parcial', 'sentenca_improcedente', 'acordo')
     and not 'distribuicao' = any (t.done) then
    raise exception 'not_distributed' using errcode = '22023';
  end if;
  if p_step = 'audiencia_realizada' and not 'audiencia' = any (t.done) then
    raise exception 'no_hearing' using errcode = '22023';
  end if;
  if p_step = 'audiencia_realizada' and t.hearing_at > now() then
    raise exception 'hearing_later' using errcode = '22023';
  end if;
  if p_step in ('sentenca', 'sentenca_parcial', 'sentenca_improcedente', 'acordo') and v_judged then
    raise exception 'already' using errcode = '22023';
  end if;
  if p_step in ('recurso_re', 'transito', 'arquivamento') and not v_judged then
    raise exception 'no_judgment' using errcode = '22023';
  end if;
  if p_step = 'alvara' and (not (t.done && array['transito', 'acordo']) or 'sentenca_improcedente' = any (t.done)) then
    raise exception 'nothing_to_release' using errcode = '22023';
  end if;
  v_at := date_trunc('minute', now() + interval '10 minutes');
  v_body := case p_step
    when 'distribuicao' then 'Processo distribuído por sorteio ao 1º Juizado Especial Cível da Comarca de '
      || coalesce(l.comarca, 'Goiânia') || '. Cite-se a parte ré.'
    when 'audiencia' then 'Designo audiência de conciliação para o dia '
      || to_char(v_at at time zone 'America/Sao_Paulo', 'DD/MM/YYYY') || ', às '
      || to_char(v_at at time zone 'America/Sao_Paulo', 'HH24:MI')
      || ', por videoconferência, na sala virtual https://sala.tribunal-de-teste.invalid/' || substr(l.cnj, 1, 7)
      || '. Intimem-se as partes.'
    when 'audiencia_realizada' then 'Aberta a audiência de conciliação, as partes não chegaram a acordo. A parte ré '
      || 'apresentou contestação. Venham os autos conclusos.'
    when 'manifestacao' then 'Intime-se a parte autora para, no prazo de 15 (quinze) dias, apresentar réplica à '
      || 'contestação.'
    when 'sentenca' then 'Ante o exposto, JULGO PROCEDENTE o pedido para condenar a parte ré ao pagamento de '
      || 'R$ 5.000,00 a título de danos morais. Sem custas e honorários nesta instância (art. 55 da Lei nº 9.099/1995).'
    when 'sentenca_parcial' then 'Ante o exposto, JULGO PARCIALMENTE PROCEDENTE o pedido para condenar a parte ré ao '
      || 'pagamento de R$ 2.000,00 a título de danos morais, e improcedentes os demais pedidos.'
    when 'sentenca_improcedente' then 'Ante o exposto, JULGO IMPROCEDENTE o pedido. Sem custas e honorários nesta '
      || 'instância.'
    when 'acordo' then 'HOMOLOGO o acordo celebrado entre as partes, para que produza seus efeitos jurídicos, e julgo '
      || 'extinto o processo com resolução do mérito.'
    when 'recurso_re' then 'A parte ré interpôs recurso inominado. Intime-se a parte recorrida para, no prazo de 10 (dez) '
      || 'dias, apresentar contrarrazões.'
    when 'transito' then 'Certifico que a sentença transitou em julgado.'
    when 'alvara' then 'Expeça-se alvará em favor da parte autora para o levantamento do valor depositado.'
    when 'arquivamento' then 'Arquivem-se os autos definitivamente.'
  end;
  if v_body is null then
    raise exception 'step_unknown' using errcode = '22023';
  end if;
  v_doc := case when p_step like 'sentenca%' or p_step = 'acordo' then 'Sentença'
                when p_step in ('transito', 'distribuicao') then 'Certidão' else 'Despacho' end;
  select w.user_id into v_lawyer from lawsuits.lawyers w where w.lawsuit_id = l.id order by w.position limit 1;
  insert into lawsuits.publications (org_id, hash, court, cnj, available_on, kind, document_type, body, unit, class_name,
    origin, lawsuit_id, case_id, ack_user)
  values (firm, 'teste:' || gen_random_uuid(), l.court, l.cnj, private.brasilia_today(), v_kind, v_doc, v_body,
          '1º Juizado Especial Cível da Comarca de ' || coalesce(l.comarca, 'Goiânia'),
          'Procedimento do Juizado Especial Cível', 'test', l.id, l.case_id, v_lawyer)
  returning id into v_id;
  perform private.enqueue('lawsuits.publication_read', v_id::text, firm);
  update test.court_lawsuits
  set done = array_append(done, p_step), hearing_at = case when p_step = 'audiencia' then v_at else hearing_at end,
      updated_at = now()
  where lawsuit_id = l.id;
  return p_step;
end
$$;
