-- A draft signature is evidence of the client's actual selection, not approval
-- by staff and not a substitute for a video or a submitted production order.
create or replace function public.record_draft_authorization(
  p_project_id text,
  p_video_file_id text,
  p_signer_name text,
  p_accepted boolean,
  p_terms_version text,
  p_locale text
) returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_project public.video_projects%rowtype;
  v_previous public.consent_records%rowtype;
  v_video text;
  v_assets jsonb;
  v_id uuid;
begin
  if auth.uid() is null then raise exception 'authentication_required'; end if;
  if p_accepted is null then raise exception 'invalid_acceptance'; end if;
  if p_locale not in ('zh', 'en') then raise exception 'invalid_locale'; end if;
  if length(trim(coalesce(p_terms_version, ''))) = 0 or length(p_terms_version) > 100 then
    raise exception 'invalid_terms_version';
  end if;
  if length(coalesce(p_signer_name, '')) > 200 then raise exception 'invalid_signer_name'; end if;
  if p_accepted and length(trim(coalesce(p_signer_name, ''))) = 0 then
    raise exception 'signer_name_required';
  end if;
  select * into v_project from public.video_projects where id = p_project_id for update;
  if not found or v_project.client_id <> auth.uid() then raise exception 'project_not_found'; end if;
  if v_project.status not in ('draft', 'payment_required') then raise exception 'project_not_draft'; end if;
  v_video := nullif(v_project.raw_materials->'authorizationVideo'->>'fileId', '');
  if v_video is distinct from nullif(p_video_file_id, '') then raise exception 'authorization_video_changed'; end if;
  if p_accepted and v_video is not null and exists (
    select 1 from public.authorization_video_reviews
    where client_id = auth.uid() and video_file_id = v_video and decision = 'revoked'
  ) then raise exception 'authorization_revoked'; end if;
  v_assets := case when v_video is null then '[]'::jsonb else jsonb_build_array(v_video) end;

  select * into v_previous from public.consent_records
    where user_id = auth.uid() and project_id = p_project_id
      and consent_type = 'likeness_voice_processing'
    order by accepted_at desc, id desc limit 1;

  -- Do not manufacture a signature for unchecked, never-signed drafts.
  if not p_accepted and v_previous.id is null then return null; end if;
  if v_previous.id is not null and v_previous.revoked_at is null
     and v_previous.accepted = p_accepted
     and v_previous.signer_name = trim(coalesce(p_signer_name, ''))
     and v_previous.terms_version = p_terms_version
     and v_previous.asset_refs = v_assets then return v_previous.id; end if;

  insert into public.consent_records (
    user_id, project_id, consent_type, terms_version, signer_name, asset_refs, accepted, accepted_at, metadata
  ) values (
    auth.uid(), p_project_id, 'likeness_voice_processing', p_terms_version,
    trim(coalesce(p_signer_name, '')), v_assets, p_accepted, clock_timestamp(),
    jsonb_build_object('source', 'draft_authorization', 'locale', p_locale,
      'checkbox_id', 'schedule1_unified_authorization',
      'checkbox_text', case when p_locale = 'zh'
        then '本人作为出镜人，同意《肖像、声音与生物识别授权》与《生物识别隐私告知》。'
        else 'I agree to the Likeness & Biometric Authorization and Biometric Privacy Notice.' end)
  ) returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function public.record_draft_authorization(text, text, text, boolean, text, text) from public, anon;
grant execute on function public.record_draft_authorization(text, text, text, boolean, text, text) to authenticated;
