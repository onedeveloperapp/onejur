-- The stand-in of a court's course for development (parity TB-061): what the test court did with a test firm's lawsuit,
-- as movements, oldest first. The worker calls it only outside production.
create or replace function worker.course_stand_in(p_cnj text) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('found', true,
    'proceeding', jsonb_build_object('unit', '1º Juizado Especial Cível do tribunal de teste', 'className',
      case l.kind when 'comum' then 'Procedimento Comum Cível' else 'Procedimento do Juizado Especial Cível' end,
      'status', case when 'arquivamento' = any (c.done) then 'Arquivado' else 'Em andamento' end, 'secret', false,
      'finalOn', null),
    'movements', coalesce((select jsonb_agg(jsonb_build_object(
        'id', 'teste-' || d.step, 'at', (l.filed_on + d.ord)::timestamptz,
        'title', case d.step when 'distribuicao' then 'Distribuído por sorteio'
                             when 'audiencia' then 'Audiência designada'
                             when 'audiencia_realizada' then 'Audiência realizada'
                             when 'manifestacao' then 'Juntada de petição'
                             when 'sentenca' then 'Sentença de procedência'
                             when 'sentenca_parcial' then 'Sentença de procedência em parte'
                             when 'sentenca_improcedente' then 'Sentença de improcedência'
                             when 'acordo' then 'Homologação de acordo'
                             when 'recurso_re' then 'Recurso inominado interposto'
                             when 'transito' then 'Trânsito em julgado'
                             when 'alvara' then 'Expedição de alvará'
                             when 'arquivamento' then 'Arquivamento definitivo'
                             else d.step end,
        'detail', null, 'by', 'Tribunal de teste') order by d.ord)
      from unnest(c.done) with ordinality d(step, ord)), '[]'::jsonb))
  from lawsuits.lawsuits l
  join test.court_lawsuits c on c.lawsuit_id = l.id
  where l.cnj = regexp_replace(p_cnj, '\D', '', 'g')
  limit 1
$$;
