-- Run only in the initialized test database, after both authorization migrations.
-- The fixture and all test changes are rolled back.
begin;
do $$
declare
  v_client uuid;
  v_admin uuid;
  v_producer uuid;
  v_project text := 'test-authorization-' || gen_random_uuid()::text;
  v_video text := 'test-authorization-video';
  v_first uuid;
  v_same uuid;
  v_unchecked uuid;
  v_review public.authorization_video_reviews%rowtype;
begin
  select id into v_client from auth.users where email = 'client@nextgenavatar.test';
  select id into v_admin from auth.users where email = 'admin@nextgenavatar.test';
  select id into v_producer from auth.users where email = 'producer@nextgenavatar.test';
  if v_client is null or v_admin is null or v_producer is null then raise exception 'test_accounts_missing'; end if;
  insert into public.video_projects(id, client_id, raw_materials)
    values (v_project, v_client, jsonb_build_object('authorizationVideo', jsonb_build_object('fileId', v_video)));
  perform set_config('request.jwt.claim.sub', v_client::text, true);
  if public.record_draft_authorization(v_project, v_video, 'Test Signer', false, '2026-11-19-final', 'en') is not null then
    raise exception 'unchecked_draft_created_signature';
  end if;
  v_first := public.record_draft_authorization(v_project, v_video, 'Test Signer', true, '2026-11-19-final', 'en');
  v_same := public.record_draft_authorization(v_project, v_video, 'Test Signer', true, '2026-11-19-final', 'en');
  if v_first is null or v_first <> v_same then raise exception 'signature_idempotence_failed'; end if;
  v_unchecked := public.record_draft_authorization(v_project, v_video, 'Test Signer', false, '2026-11-19-final', 'en');
  if v_unchecked is null or v_unchecked = v_first then raise exception 'unchecked_state_failed'; end if;
  v_first := public.record_draft_authorization(v_project, v_video, 'Test Signer', true, '2026-11-19-final', 'en');
  begin
    perform public.record_draft_authorization(v_project, 'wrong-video', 'Test Signer', true, '2026-11-19-final', 'en');
    raise exception 'wrong_video_was_accepted';
  exception when others then if sqlerrm <> 'authorization_video_changed' then raise; end if; end;
  perform set_config('request.jwt.claim.sub', v_producer::text, true);
  begin
    perform public.record_draft_authorization(v_project, v_video, 'Other User', true, '2026-11-19-final', 'en');
    raise exception 'other_users_signature_was_accepted';
  exception when others then if sqlerrm <> 'project_not_found' then raise; end if; end;
  begin
    perform public.review_authorization_video(v_project, v_video, 'reviewed', '');
    raise exception 'producer_review_was_accepted';
  exception when others then if sqlerrm <> 'admin_permission_required' then raise; end if; end;
  perform set_config('request.jwt.claim.sub', v_admin::text, true);
  select * into v_review from public.review_authorization_video(v_project, v_video, 'reviewed', '');
  if v_review.decision <> 'reviewed' then raise exception 'review_failed'; end if;
  select * into v_review from public.review_authorization_video(v_project, v_video, 'revoked', 'Test revocation');
  if v_review.decision <> 'revoked' then raise exception 'revocation_failed'; end if;
  if not exists (select 1 from public.consent_records where id = v_first and revoked_at is not null) then
    raise exception 'signature_not_revoked';
  end if;
  perform set_config('request.jwt.claim.sub', v_client::text, true);
  begin
    perform public.record_draft_authorization(v_project, v_video, 'Test Signer', true, '2026-11-19-final', 'en');
    raise exception 'revoked_video_was_accepted';
  exception when others then if sqlerrm <> 'authorization_revoked' then raise; end if; end;
  begin
    update public.video_projects set status = 'submitted' where id = v_project;
    raise exception 'revoked_video_was_submitted';
  exception when others then if sqlerrm <> 'authorization_revoked' then raise; end if; end;
end $$;
select 'authorization_draft_review_passed' as test_result;
rollback;
