-- The lawyer who signs an article of the firm's site says yes, or asks OneJur to change it (parity MK-059): only that
-- lawyer, at aal2, never in a support visit. A yes needs the very text they read (its fingerprint) and nothing the
-- OAB's rule still finds; it goes live with the next publication. A return goes back to OneJur with what to change.
create or replace function api.site_article_decide(p_article uuid, p_approve boolean, p_hash text,
                                                   p_note text default null) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.site_person();
  a site.site_articles;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  select * into a from site.site_articles x where x.id = p_article and x.org_id = firm for update;
  if not found then
    raise exception 'article_not_found' using errcode = 'P0002';
  end if;
  if a.author_id is distinct from auth.uid() then
    raise exception 'not_author' using errcode = '42501';
  end if;
  if a.state <> 'waiting' then
    raise exception 'not_waiting' using errcode = '22023';
  end if;
  if p_hash is distinct from private.site_article_hash(a.id) then
    raise exception 'article_changed' using errcode = '40001';
  end if;
  if p_approve then
    if jsonb_array_length(a.findings) > 0 then
      raise exception 'findings' using errcode = '22023';
    end if;
    update site.site_articles
    set state = 'approved', approved_at = now(), approved_by = auth.uid(), return_note = null, updated_at = now()
    where id = a.id;
    perform private.site_changed(firm);
    perform private.site_map_soon(firm);
  else
    if v_note is null or char_length(v_note) not between 3 and 600 then
      raise exception 'note_invalid' using errcode = '22023';
    end if;
    update site.site_articles set state = 'writing', return_note = v_note, asked_at = now(), updated_at = now()
    where id = a.id;
    perform private.enqueue('site.article_write', a.id::text, firm);
  end if;
  perform private.record_audit(case when p_approve then 'site.article_approved' else 'site.article_returned' end,
    firm, 'site_article', a.id::text, jsonb_build_object('hash', p_hash));
  perform private.site_attention(firm);
end
$$;
