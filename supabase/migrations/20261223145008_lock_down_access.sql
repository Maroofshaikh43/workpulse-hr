-- 1. Remove every existing rule on the app's tables and files.
do $$
declare p record;
begin
  for p in select schemaname, tablename, policyname from pg_policies
           where schemaname = 'public'
              or (schemaname = 'storage' and tablename = 'objects' and policyname in (
                'profile_photos_authenticated','id_proofs_authenticated','salary_slips_authenticated','company_verification_docs_authenticated'))
  loop
    execute format('drop policy %I on %I.%I', p.policyname, p.schemaname, p.tablename);
  end loop;
end $$;

drop function if exists public.get_my_company_id();
drop function if exists public.is_manager();
drop function if exists public.is_super_admin();

update storage.buckets set public = false
where id in ('profile-photos','id-proofs','salary-slips','company-verification');

-- 2. Helpers live in a schema the API does not expose. A deactivated person has no company.
create schema if not exists private;
grant usage on schema private to authenticated;

create or replace function private.my_company() returns uuid
language sql stable security definer set search_path = '' as
$$ select company_id from public.users where id = auth.uid() and is_active $$;

create or replace function private.my_role() returns text
language sql stable security definer set search_path = '' as
$$ select role from public.users where id = auth.uid() and is_active $$;

create or replace function private.is_super_admin() returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.platform_super_admins where id = auth.uid()) $$;

create or replace function private.manages(target_company uuid) returns boolean
language sql stable security definer set search_path = '' as
$$ select coalesce(target_company = private.my_company() and private.my_role() in ('admin','hr'), false) $$;

create or replace function private.in_company(target_user uuid, target_company uuid) returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.users where id = target_user and company_id = target_company) $$;

create or replace function private.is_my_file(file_name text) returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (
     select 1 from public.users u where u.id = auth.uid() and u.is_active
       and (right(u.profile_photo_url, length(file_name)) = file_name
         or right(u.id_proof_url, length(file_name)) = file_name)) $$;

revoke execute on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;

-- 3. Table rules. Chat and meeting tables have no rules, so nobody can reach them: the app no longer uses them.
create policy super_admins_self on public.platform_super_admins for select to authenticated using (id = auth.uid());

create policy companies_read on public.companies for select to authenticated
  using (id = private.my_company() or private.is_super_admin());
create policy companies_edit on public.companies for update to authenticated
  using (private.is_super_admin() or (id = private.my_company() and private.my_role() = 'admin'))
  with check (private.is_super_admin() or (id = private.my_company() and private.my_role() = 'admin'));

create policy users_read on public.users for select to authenticated
  using (id = auth.uid() or private.is_super_admin() or private.manages(company_id)
    or (company_id = private.my_company() and role in ('admin','hr')));
create policy users_add_employee on public.users for insert to authenticated
  with check (private.manages(company_id) and role = 'employee' and profile_photo_url is null and id_proof_url is null);
create policy users_edit on public.users for update to authenticated
  using ((id = auth.uid() and is_active) or private.is_super_admin() or private.manages(company_id))
  with check (id = auth.uid() or private.is_super_admin() or private.manages(company_id));

create policy attendance_read on public.attendance for select to authenticated
  using ((user_id = auth.uid() and company_id = private.my_company()) or private.manages(company_id) or private.is_super_admin());
create policy attendance_check_in on public.attendance for insert to authenticated
  with check (user_id = auth.uid() and company_id = private.my_company()
    and date between current_date - 1 and current_date + 1 and check_out_time is null);
create policy attendance_check_out on public.attendance for update to authenticated
  using (user_id = auth.uid() and company_id = private.my_company() and check_out_time is null
    and date between current_date - 1 and current_date + 1)
  with check (user_id = auth.uid() and company_id = private.my_company());

create policy leaves_read on public.leaves for select to authenticated
  using ((user_id = auth.uid() and company_id = private.my_company()) or private.manages(company_id));
create policy leaves_request on public.leaves for insert to authenticated
  with check (user_id = auth.uid() and company_id = private.my_company() and status = 'pending' and reviewed_by is null);
create policy leaves_review on public.leaves for update to authenticated
  using (private.manages(company_id) and user_id <> auth.uid())
  with check (private.manages(company_id) and reviewed_by = auth.uid());

create policy salary_read on public.salary_slips for select to authenticated
  using ((user_id = auth.uid() and company_id = private.my_company()) or private.manages(company_id));
create policy salary_add on public.salary_slips for insert to authenticated
  with check (private.manages(company_id) and private.in_company(user_id, company_id) and uploaded_by = auth.uid());

create policy broadcasts_read on public.broadcasts for select to authenticated
  using (company_id = private.my_company() and (sender_id = auth.uid() or private.manages(company_id)
    or to_group in ('all', private.my_role())
    or to_group = (select u.department from public.users u where u.id = auth.uid())));
create policy broadcasts_send on public.broadcasts for insert to authenticated
  with check (sender_id = auth.uid() and company_id = private.my_company()
    and (private.manages(company_id) or to_group in ('hr','admin')));

create policy reports_read on public.daily_reports for select to authenticated
  using ((user_id = auth.uid() and company_id = private.my_company()) or private.manages(company_id));
create policy reports_add on public.daily_reports for insert to authenticated
  with check (user_id = auth.uid() and company_id = private.my_company());
create policy reports_edit on public.daily_reports for update to authenticated
  using (user_id = auth.uid() and company_id = private.my_company())
  with check (user_id = auth.uid() and company_id = private.my_company());

create policy submissions_read on public.daily_report_submissions for select to authenticated
  using ((user_id = auth.uid() and company_id = private.my_company()) or private.manages(company_id));
create policy submissions_add on public.daily_report_submissions for insert to authenticated
  with check (user_id = auth.uid() and company_id = private.my_company());
create policy submissions_edit on public.daily_report_submissions for update to authenticated
  using (user_id = auth.uid() and company_id = private.my_company())
  with check (user_id = auth.uid() and company_id = private.my_company());

create policy documents_read on public.company_verification_documents for select to authenticated
  using (private.is_super_admin() or (company_id = private.my_company() and private.my_role() = 'admin'));
create policy documents_add on public.company_verification_documents for insert to authenticated
  with check (company_id = private.my_company() and private.my_role() = 'admin' and uploaded_by = auth.uid());

create policy assets_read on public.assets for select to authenticated
  using ((assigned_to = auth.uid() and company_id = private.my_company()) or private.manages(company_id) or private.is_super_admin());
create policy assets_add on public.assets for insert to authenticated
  with check (private.manages(company_id) and (assigned_to is null or private.in_company(assigned_to, company_id)));

create policy notifications_read on public.notifications for select to authenticated using (recipient_user_id = auth.uid());
create policy notifications_mark on public.notifications for update to authenticated
  using (recipient_user_id = auth.uid()) with check (recipient_user_id = auth.uid());
create policy preferences_self on public.notification_preferences for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- 4. Column guards. Row rules cannot say which columns may change, so triggers do.
create or replace function private.guard_users() returns trigger
language plpgsql security definer set search_path = '' as $$
declare my_role text := private.my_role();
begin
  if auth.uid() is null or private.is_super_admin() then return new; end if;
  if (new.id, new.company_id, new.email, new.created_at) is distinct from (old.id, old.company_id, old.email, old.created_at) then
    raise exception 'These details cannot be changed';
  end if;
  if new.role is distinct from old.role and (my_role is distinct from 'admin' or old.id = auth.uid()) then
    raise exception 'Only another admin can change this role';
  end if;
  if old.role = 'admin' and old.id <> auth.uid() and my_role is distinct from 'admin' then
    raise exception 'Only an admin can edit an admin account';
  end if;
  if my_role is null or my_role not in ('admin','hr') then
    if (new.name, new.department, new.is_active, new.daily_report_drive_url)
       is distinct from (old.name, old.department, old.is_active, old.daily_report_drive_url) then
      raise exception 'Ask your HR team to change these details';
    end if;
    if new.profile_photo_url is distinct from old.profile_photo_url and old.profile_photo_url is not null then
      raise exception 'Ask your HR team to reset your photo first';
    end if;
  end if;
  -- A file link also grants access to that file, so it may only point to the person's own folder.
  if new.profile_photo_url is distinct from old.profile_photo_url and new.profile_photo_url is not null
     and not (old.id = auth.uid() and starts_with(new.profile_photo_url, old.company_id || '/' || old.id || '/')) then
    raise exception 'Invalid photo';
  end if;
  if new.id_proof_url is distinct from old.id_proof_url and new.id_proof_url is not null
     and not (old.id = auth.uid() and starts_with(new.id_proof_url, old.company_id || '/' || old.id || '/')) then
    raise exception 'Invalid ID proof';
  end if;
  return new;
end $$;
create trigger guard_users before update on public.users for each row execute function private.guard_users();

create or replace function private.guard_companies() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or private.is_super_admin() then return new; end if;
  if (new.id, new.company_code, new.status, new.verification_notes, new.verified_at, new.verified_by, new.created_at)
     is distinct from (old.id, old.company_code, old.status, old.verification_notes, old.verified_at, old.verified_by, old.created_at)
     or (new.verification_status is distinct from old.verification_status and new.verification_status <> 'under_review') then
    raise exception 'Only the platform team can change approval details';
  end if;
  return new;
end $$;
create trigger guard_companies before update on public.companies for each row execute function private.guard_companies();

create or replace function private.guard_attendance() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return new; end if;
  if to_jsonb(new) - 'check_out_time' is distinct from to_jsonb(old) - 'check_out_time' then
    raise exception 'Only the check-out time can be added';
  end if;
  return new;
end $$;
create trigger guard_attendance before update on public.attendance for each row execute function private.guard_attendance();

create or replace function private.guard_leaves() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return new; end if;
  if to_jsonb(new) - 'status' - 'reviewed_by' is distinct from to_jsonb(old) - 'status' - 'reviewed_by' then
    raise exception 'Only the decision can be changed';
  end if;
  return new;
end $$;
create trigger guard_leaves before update on public.leaves for each row execute function private.guard_leaves();

-- 5. Registration. The database decides the role, never the browser.
create or replace function public.find_company_by_code(code text)
returns table (id uuid, name text)
language sql stable security definer set search_path = '' as
$$ select c.id, c.name from public.companies c where c.company_code = code and c.status = 'approved' $$;

create or replace function public.complete_registration() returns void
language plpgsql security definer set search_path = '' as $$
declare
  me auth.users%rowtype;
  details jsonb;
  target uuid;
  code text;
begin
  select * into me from auth.users where id = auth.uid();
  if me.id is null then raise exception 'Please sign in first'; end if;
  if exists (select 1 from public.users where id = me.id) then return; end if;
  if me.email_confirmed_at is null then raise exception 'Verify your email before accessing the dashboard.'; end if;

  details := me.raw_user_meta_data -> 'registration';
  if details ->> 'kind' = 'company' then
    if coalesce(trim(details ->> 'company_name'), '') = '' then raise exception 'Company name is missing'; end if;
    loop
      code := lpad((('x' || right(replace(gen_random_uuid()::text, '-', ''), 14))::bit(56)::bigint % 10000000000)::text, 10, '0');
      exit when not exists (select 1 from public.companies where company_code = code);
    end loop;
    insert into public.companies (name, gst_number, phone, company_code, status, verification_status)
    values (left(trim(details ->> 'company_name'), 120), left(coalesce(details ->> 'gst_number', ''), 40),
            left(coalesce(details ->> 'phone', ''), 40), code, 'pending', 'pending')
    returning id into target;
    insert into public.users (id, company_id, name, email, phone, department, role, is_active)
    values (me.id, target, left(trim(details ->> 'company_name'), 120), me.email,
            left(coalesce(details ->> 'phone', ''), 40), 'Management', 'admin', true);
  elsif details ->> 'kind' = 'employee' then
    select c.id into target from public.companies c
    where c.company_code = details ->> 'company_code' and c.status = 'approved';
    if target is null then raise exception 'That company code is not active'; end if;
    insert into public.users (id, company_id, name, email, phone, department, role, is_active)
    values (me.id, target, left(coalesce(nullif(trim(details ->> 'name'), ''), me.email), 120), me.email,
            left(coalesce(details ->> 'phone', ''), 40), left(coalesce(details ->> 'department', ''), 80), 'employee', true);
  else
    raise exception 'This account is not linked to a company. Please register first.';
  end if;
end $$;

revoke execute on function public.complete_registration() from public, anon;
grant execute on function public.complete_registration() to authenticated;
revoke execute on function public.find_company_by_code(text) from public;
grant execute on function public.find_company_by_code(text) to anon, authenticated;

-- 6. Files are private. Folders are company_id/user_id/...
create policy wp_identity_read on storage.objects for select to authenticated
  using (bucket_id in ('profile-photos','id-proofs') and (private.is_super_admin() or private.is_my_file(name)
    or ((storage.foldername(name))[1] = private.my_company()::text and private.my_role() in ('admin','hr'))));
create policy wp_identity_add on storage.objects for insert to authenticated
  with check (bucket_id in ('profile-photos','id-proofs')
    and (storage.foldername(name))[1] = private.my_company()::text and (storage.foldername(name))[2] = auth.uid()::text);
create policy wp_salary_read on storage.objects for select to authenticated
  using (bucket_id = 'salary-slips' and (storage.foldername(name))[1] = private.my_company()::text
    and ((storage.foldername(name))[2] = auth.uid()::text or private.my_role() in ('admin','hr')));
create policy wp_salary_add on storage.objects for insert to authenticated
  with check (bucket_id = 'salary-slips' and (storage.foldername(name))[1] = private.my_company()::text
    and private.my_role() in ('admin','hr'));
create policy wp_company_docs_read on storage.objects for select to authenticated
  using (bucket_id = 'company-verification' and (private.is_super_admin()
    or ((storage.foldername(name))[1] = private.my_company()::text and private.my_role() = 'admin')));
create policy wp_company_docs_add on storage.objects for insert to authenticated
  with check (bucket_id = 'company-verification' and (storage.foldername(name))[1] = private.my_company()::text
    and private.my_role() = 'admin');
