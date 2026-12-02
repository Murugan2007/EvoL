-- 0013: course level label. Re-runnable.
alter table public.batches add column if not exists level text;
alter table public.batches drop constraint if exists batches_level_ok;
alter table public.batches add constraint batches_level_ok check (level is null or level in ('Foundation', 'Basics', 'Intermediate', 'Advanced')) not valid;
