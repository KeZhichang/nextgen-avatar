alter table public.video_style_previews
  add column storage_path text,
  add constraint video_style_previews_storage_path check (
    storage_path is null or (
      video_url = '' and storage_path ~ ('^' || video_style || '/[0-9a-f-]{36}\.(mp4|webm)$')
    )
  );

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('video-style-previews', 'video-style-previews', false, 52428800, array['video/mp4', 'video/webm']);

create policy video_style_uploads_read on storage.objects for select to authenticated
  using (
    bucket_id = 'video-style-previews' and (
      public.is_active_team_admin() or exists (
        select 1 from public.video_style_previews where storage_path = storage.objects.name
      )
    )
  );

create policy video_style_uploads_admin_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'video-style-previews'
    and name ~ '^(presenter|cinematic)/[0-9a-f-]{36}\.(mp4|webm)$'
    and public.is_active_team_admin()
  );

create policy video_style_uploads_admin_cleanup on storage.objects for delete to authenticated
  using (
    bucket_id = 'video-style-previews'
    and public.is_active_team_admin()
    and not exists (
      select 1 from public.video_style_previews where storage_path = storage.objects.name
    )
  );
