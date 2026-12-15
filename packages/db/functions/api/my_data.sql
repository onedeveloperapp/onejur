-- Everything OneJur keeps of the person who asks, for them to take away (parity ID-A13; D10; LGPD, art. 18): the
-- account and its factors, the preferences, the bar, the firm they are in, the legal texts accepted, every entry kept,
-- the support's visits, the bell, what they did (the trail of their own acts), the custodies they gave (never what is
-- sealed) and their requests. Never what is the firm's or of another person. On the record; with a firm or without.
create or replace function api.my_data() returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  v jsonb;
begin
  if uid is null or not private.aal_ok() then
    raise exception 'no_session' using errcode = '42501';
  end if;
  select jsonb_build_object(
    'gerado_em', now(),
    'conta', jsonb_build_object(
      'nome', p.display_name, 'email', u.email, 'criada_em', u.created_at, 'ultima_entrada', u.last_sign_in_at,
      'segundo_fator', coalesce((
        select jsonb_agg(jsonb_build_object('criado_em', f.created_at, 'situacao', f.status) order by f.created_at)
        from auth.mfa_factors f where f.user_id = uid), '[]'::jsonb)),
    'preferencias', (
      select jsonb_build_object('whatsapp', s.whatsapp, 'fuso_horario', s.time_zone, 'novidades_por_email', s.news_by_email,
        'avisos_urgentes_no_whatsapp', s.team_whatsapp)
      from core.person_settings s where s.user_id = uid),
    'oab', coalesce((
      select jsonb_agg(jsonb_build_object('uf', b.uf, 'numero', b.number, 'tipo', b.kind, 'desde', b.created_at)
                       order by b.created_at)
      from core.bar_registrations b where b.user_id = uid), '[]'::jsonb),
    'escritorio', (
      select jsonb_build_object('nome', f.name, 'papel', m.role, 'funcao', m.firm_function, 'desde', m.created_at)
      from core.memberships m join core.firms f on f.id = m.org_id where m.user_id = uid),
    'textos_aceitos', coalesce((
      select jsonb_agg(jsonb_build_object('texto', t.title, 'versao', t.version, 'aceito_em', a.accepted_at,
                                          'revogado_em', a.revoked_at) order by a.accepted_at)
      from core.consent_acceptances a join core.consent_terms t on t.id = a.term_id where a.user_id = uid), '[]'::jsonb),
    'entradas', coalesce((
      select jsonb_agg(jsonb_build_object('em', e.created_at, 'tipo', case e.event when 'factor' then 'segundo fator'
                                          else 'entrada' end, 'endereco', host(e.ip), 'navegador', e.user_agent)
                       order by e.created_at)
      from ops.access_events e where e.user_id = uid), '[]'::jsonb),
    'visitas_do_suporte', coalesce((
      select jsonb_agg(jsonb_build_object('inicio', v.started_at, 'fim', v.ended_at, 'motivo', v.reason)
                       order by v.started_at)
      from ops.support_visits v where v.user_id = uid), '[]'::jsonb),
    'avisos', coalesce((
      select jsonb_agg(jsonb_build_object('em', n.created_at, 'tipo', n.kind, 'lido_em', n.read_at) order by n.created_at)
      from msg.notifications n where n.user_id = uid), '[]'::jsonb),
    'o_que_fez', coalesce((
      select jsonb_agg(jsonb_build_object('em', e.created_at, 'acao', a.description) order by e.created_at)
      from ops.audit_events e join ref.audit_actions a on a.action = e.action
      where e.actor_id = uid and e.actor_type = 'person'), '[]'::jsonb),
    'custodias', coalesce((
      select jsonb_agg(jsonb_build_object('conta', c.label, 'situacao', c.status, 'desde', c.connected_at,
                                          'vale_ate', c.expires_at) order by c.created_at)
      from core.connections c where c.owner_id = uid), '[]'::jsonb),
    'pedidos', coalesce((
      select jsonb_agg(jsonb_build_object('tipo', 'exclusão da conta', 'feito_em', q.asked_at, 'situacao',
                                          case q.state when 'open' then 'aberto' when 'withdrawn' then 'retirado'
                                            when 'declined' then 'respondido' else 'feito' end,
                                          'o_que_escreveu', q.note, 'resposta', q.answer) order by q.asked_at)
      from core.person_data_requests q where q.user_id = uid), '[]'::jsonb)
  ) into v
  from auth.users u left join core.profiles p on p.id = u.id
  where u.id = uid;
  perform private.record_audit('core.data_exported', private.firm(), 'person', uid::text);
  return v;
end
$$;
