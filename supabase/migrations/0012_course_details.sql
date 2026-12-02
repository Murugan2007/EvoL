-- 0012: richer course pages (what you'll learn, what you receive, prizes, who it's for, what you need). Re-runnable.
alter table public.batches
  add column if not exists learn_points text,
  add column if not exists includes text,
  add column if not exists prizes text,
  add column if not exists who_for text,
  add column if not exists requirements text;
alter table public.batches drop constraint if exists batches_details_len;
alter table public.batches add constraint batches_details_len check (
  coalesce(char_length(learn_points), 0) <= 1500 and coalesce(char_length(includes), 0) <= 1500 and coalesce(char_length(prizes), 0) <= 1500
  and coalesce(char_length(who_for), 0) <= 600 and coalesce(char_length(requirements), 0) <= 800
) not valid;
