-- Keep draft creation compatible with clients that rely on a database-generated ID.
alter table public.video_projects alter column id set default gen_random_uuid()::text;

-- INSERT ... RETURNING checks visibility before the new row can be looked up again.
drop policy video_projects_select on public.video_projects;
create policy video_projects_select on public.video_projects for select
  using (client_id = auth.uid() or public.can_access_video_project(id));

create policy project_media_read on storage.objects for select to authenticated
  using (
    bucket_id = 'order-media'
    and (storage.foldername(name))[1] = 'projects'
    and public.can_access_video_project((storage.foldername(name))[2])
  );

create policy project_media_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'order-media'
    and (storage.foldername(name))[1] = 'projects'
    and public.can_access_video_project((storage.foldername(name))[2])
  );

create table public.video_style_previews (
  video_style text primary key check (video_style in ('presenter', 'cinematic')),
  video_url text not null check (
    video_url = '' or (length(video_url) <= 2048 and video_url ~ '^https://[^[:space:]]+$')
  )
);

alter table public.video_style_previews enable row level security;
grant select, insert, update on public.video_style_previews to authenticated;

create function public.is_active_team_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.team_members
    where user_id = auth.uid() and active and role_id = 'admin'
  );
$$;

revoke execute on function public.is_active_team_admin() from public, anon;
grant execute on function public.is_active_team_admin() to authenticated;

create policy video_style_previews_read on public.video_style_previews
  for select to authenticated using (true);

create policy video_style_previews_admin_insert on public.video_style_previews
  for insert to authenticated with check (public.is_active_team_admin());

create policy video_style_previews_admin_update on public.video_style_previews
  for update to authenticated using (public.is_active_team_admin())
  with check (public.is_active_team_admin());

-- Commit the reservation, avatar, and consents with the submission in one transaction.
create or replace function public.submit_video_project(
  p_project_id text,
  p_brand_id uuid,
  p_consents jsonb,
  p_signer_name text,
  p_terms_version text
)
returns jsonb
language plpgsql
set search_path = public
as $$
declare
  v_project public.video_projects%rowtype;
  v_avatar_id uuid;
  v_asset_refs jsonb;
begin
  select * into v_project
  from public.video_projects
  where id = p_project_id and client_id = auth.uid()
  for update;
  if not found then
    raise exception 'project_not_found';
  end if;

  if v_project.status not in ('draft', 'payment_required') then
    if v_project.submitted_at is not null
       and (v_project.uses_existing_avatar or v_project.avatar_profile_id is not null)
       and exists (
         select 1 from public.consent_records
         where project_id = p_project_id and user_id = v_project.client_id
           and consent_type = 'service_terms' and accepted
       ) then
      return to_jsonb(v_project);
    end if;
    if v_project.status <> 'submitted' then
      raise exception 'project_not_editable';
    end if;
  end if;

  if (select count(distinct item->>'consentType')
      from jsonb_array_elements(p_consents) as item
      where item->'accepted' = 'true'::jsonb
        and item->>'consentType' in ('likeness_voice_processing', 'digital_avatar_creation', 'service_terms')) <> 3 then
    raise exception 'required_consents_missing';
  end if;

  if p_brand_id is not null and not exists (
    select 1 from public.brand_profiles where id = p_brand_id and user_id = v_project.client_id
  ) then
    raise exception 'project_brand_not_found';
  end if;

  perform public.reserve_project_entitlement(p_project_id, v_project.entitlement_type);

  v_avatar_id := v_project.avatar_profile_id;
  if not v_project.uses_existing_avatar and v_avatar_id is null then
    insert into public.avatar_profiles (
      user_id, version_number, display_name, status, source_photos,
      voice_sample, appearance_preferences, is_active
    ) values (
      v_project.client_id,
      (select coalesce(max(version_number), 0) + 1 from public.avatar_profiles where user_id = v_project.client_id),
      coalesce(nullif(v_project.about_snapshot->>'fullName', ''), p_signer_name) || ' Avatar',
      'preparing_candidates', coalesce(v_project.raw_materials->'photos', '[]'::jsonb),
      nullif(v_project.raw_materials->'voice', 'null'::jsonb),
      coalesce(v_project.raw_materials->>'appearancePreferences', ''), false
    ) returning id into v_avatar_id;
  end if;

  select coalesce(jsonb_agg(photo->>'fileId') filter (where photo->>'fileId' is not null), '[]'::jsonb)
  into v_asset_refs
  from jsonb_array_elements(coalesce(v_project.raw_materials->'photos', '[]'::jsonb)) as photo;
  if v_project.raw_materials->'voice'->>'fileId' is not null then
    v_asset_refs := v_asset_refs || jsonb_build_array(v_project.raw_materials->'voice'->>'fileId');
  end if;

  insert into public.consent_records (
    user_id, project_id, avatar_profile_id, consent_type, terms_version,
    signer_name, asset_refs, accepted
  )
  select v_project.client_id, p_project_id, v_avatar_id, consent.consent_type, p_terms_version,
    p_signer_name, v_asset_refs, consent.accepted
  from (
    select item->>'consentType' as consent_type, bool_or(item->'accepted' = 'true'::jsonb) as accepted
    from jsonb_array_elements(p_consents) as item
    where item->>'consentType' in (
      'likeness_voice_processing', 'digital_avatar_creation', 'service_terms', 'future_reuse', 'public_showcase'
    )
    group by item->>'consentType'
  ) as consent;

  update public.video_projects
  set brand_profile_id = p_brand_id,
      avatar_profile_id = v_avatar_id,
      approved_script_text = case when content_spec->>'entryMode' = 'own_script' then content_spec->>'scriptText' end,
      script_approved_at = case when content_spec->>'entryMode' = 'own_script' then now() end
  where id = p_project_id
  returning * into v_project;

  return to_jsonb(v_project);
end;
$$;

revoke execute on function public.submit_video_project(text, uuid, jsonb, text, text) from public, anon;
grant execute on function public.submit_video_project(text, uuid, jsonb, text, text) to authenticated;
