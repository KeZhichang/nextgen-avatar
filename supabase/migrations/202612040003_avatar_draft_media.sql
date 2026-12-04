-- Avatar draft files are private to their owner until a video project uses them.
create policy avatar_draft_media_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'order-media'
    and (storage.foldername(name))[1] = 'avatar-drafts'
    and (storage.foldername(name))[2] = auth.uid()::text
    and (storage.foldername(name))[3] in ('photos', 'voice')
    and array_length(storage.foldername(name), 1) = 3
  );

create policy avatar_draft_media_read on storage.objects for select to authenticated
  using (
    bucket_id = 'order-media'
    and (storage.foldername(name))[1] = 'avatar-drafts'
    and (
      (storage.foldername(name))[2] = auth.uid()::text
      or exists (
        select 1
        from public.video_projects as project
        where project.client_id::text = (storage.foldername(storage.objects.name))[2]
          and project.submitted_at is not null
          and public.can_access_video_project(project.id)
          and (
            project.raw_materials->'photos' @> jsonb_build_array(
              jsonb_build_object('fileId', 'sb:' || storage.objects.name)
            )
            or project.raw_materials->'voice'->>'fileId' = 'sb:' || storage.objects.name
          )
      )
    )
  );
