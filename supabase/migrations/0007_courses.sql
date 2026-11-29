-- Evol v1.5 — courses with their own banner, description and category. Run AFTER 0006. Safe to run again.
alter table public.batches
  add column if not exists banner_path text,
  add column if not exists description text,
  add column if not exists category text not null default 'Electronics',
  add column if not exists duration_label text,
  add column if not exists is_published boolean not null default true;

alter table public.batches drop constraint if exists batches_text_len;
alter table public.batches add constraint batches_text_len check (
  (description is null or char_length(description) <= 600)
  and char_length(category) between 2 and 30
  and (duration_label is null or char_length(duration_label) <= 60)
) not valid;
