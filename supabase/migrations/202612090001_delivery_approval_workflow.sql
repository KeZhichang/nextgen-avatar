-- Add internal delivery approval status between production and client download
alter type public.video_project_status add value if not exists 'pending_approval';
