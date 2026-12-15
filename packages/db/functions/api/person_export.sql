-- A person's data, for their request to receive it (parity CA-098): the record, the cases they are in (number, area,
-- stage, role), their documents (kind, name, how each stands), the client's account and its answers, and their
-- conversations with the firm's WhatsApp (each message with who wrote it and when). Who decides for the firm takes it,
-- recorded in the audit.
create or replace function api.person_export(p_person uuid) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  p core.people;
begin
  if not private.firm_decider() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select * into p from core.people x where x.id = p_person and x.org_id = firm;
  if not found then
    raise exception 'person_not_found' using errcode = 'P0002';
  end if;
  perform private.record_audit('cases.person_exported', firm, 'person', p.id::text, '{}'::jsonb);
  return jsonb_build_object(
    'pessoa', to_jsonb(p) - 'org_id' - 'read' - 'created_by' - 'erased_by',
    'casos', coalesce((select jsonb_agg(jsonb_build_object('numero', c.number, 'area', a.name, 'etapa', c.stage,
                                                           'papel', x.role, 'aberto_em', c.opened_at) order by c.number)
                       from cases.parties x join cases.cases c on c.id = x.case_id
                       left join core.firm_areas a on a.id = c.area_id where x.person_id = p.id), '[]'::jsonb),
    'documentos', coalesce((select jsonb_agg(jsonb_build_object('caso', c.number, 'tipo', d.kind, 'nome', f.name,
                                                               'estado', d.state, 'enviado_em', d.created_at)
                                             order by d.created_at)
                            from docs.case_documents d join cases.parties x on x.id = d.party_id
                            join cases.cases c on c.id = d.case_id join docs.files f on f.id = d.file_id
                            where x.person_id = p.id), '[]'::jsonb),
    'relato', coalesce((select jsonb_agg(jsonb_build_object('caso', c.number, 'tipo', a.kind, 'texto', a.text,
                                                           'em', a.created_at) order by a.created_at)
                        from cases.accounts a join cases.cases c on c.id = a.case_id
                        where a.case_id in (select x.case_id from cases.parties x where x.person_id = p.id)), '[]'::jsonb),
    'respostas', coalesce((select jsonb_agg(jsonb_build_object('caso', c.number, 'pergunta', n.question,
                                                              'resposta', n.answer, 'em', n.answered_at)
                                            order by n.created_at)
                           from cases.answers n join cases.cases c on c.id = n.case_id
                           where n.case_id in (select x.case_id from cases.parties x where x.person_id = p.id)), '[]'::jsonb),
    -- The person's answers about the firm's broadcasts, with the question each answered (D35).
    'autorizacoes', coalesce((select jsonb_agg(jsonb_build_object('pergunta', z.question, 'resposta', z.answer,
                                                                  'canal', z.channel, 'em', z.answered_at,
                                                                  'revogada_em', z.revoked_at) order by z.answered_at)
                              from msg.authorizations z where z.org_id = p.org_id and z.person_id = p.id), '[]'::jsonb),
    'conversas', coalesce((select jsonb_agg(jsonb_build_object(
                              'whatsapp', v.wa_id,
                              'mensagens', coalesce((select jsonb_agg(jsonb_build_object(
                                                        'de', case m.author when 'client' then 'pessoa' else 'escritorio' end,
                                                        'texto', m.body, 'em', coalesce(m.wa_at, m.created_at))
                                                        order by coalesce(m.wa_at, m.created_at))
                                                     from msg.messages m where m.conversation_id = v.id), '[]'::jsonb)))
                           from msg.conversations v where v.person_id = p.id and v.org_id = firm), '[]'::jsonb),
    -- The money of the person's parts and the account they receive in (FI-066).
    'livros', private.finance_person_export(p.id),
    'gerado_em', now());
end
$$;
