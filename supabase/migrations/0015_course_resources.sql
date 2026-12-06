-- 0015: per-course downloadable resource (e.g. a placement cheat sheet PDF), private to enrolled learners. Re-runnable.
alter table public.batches add column if not exists resource_title text;
alter table public.batches add column if not exists resource_path text;   -- a file in the course-files bucket, or 'builtin' (the built-in electronics cheat sheet)
alter table public.batches drop constraint if exists batches_resource_len;
alter table public.batches add constraint batches_resource_len check (coalesce(char_length(resource_title), 0) <= 80 and coalesce(char_length(resource_path), 0) <= 120) not valid;

-- Until now the built-in cheat sheet showed on every course. Keep it only on the electronics course(s).
update public.batches set resource_path = 'builtin', resource_title = coalesce(resource_title, 'Placement cheat sheet')
 where resource_path is null and course_title ilike '%electronics%';

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('course-files', 'course-files', false, 10485760, array['application/pdf'])
on conflict (id) do update set public = false, file_size_limit = 10485760, allowed_mime_types = array['application/pdf'];

drop policy if exists "course files: admin upload" on storage.objects;
create policy "course files: admin upload" on storage.objects for insert to authenticated with check (bucket_id = 'course-files' and public.is_admin());
drop policy if exists "course files: admin delete" on storage.objects;
create policy "course files: admin delete" on storage.objects for delete to authenticated using (bucket_id = 'course-files' and public.is_admin());
drop policy if exists "course files: enrolled read" on storage.objects;
create policy "course files: enrolled read" on storage.objects for select to authenticated using (
  bucket_id = 'course-files' and (
    public.is_admin()
    or exists (select 1 from public.batches b join public.registrations r on r.batch_id = b.id
                where b.resource_path = storage.objects.name and r.user_id = (select auth.uid()) and r.status = 'approved')
  )
);
