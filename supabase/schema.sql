-- LoupeUp member schema
-- Run once in the Supabase SQL editor. This file has no keys and no prices.
-- office_name is a practice name, or a school name for students.
-- Do not store patient names, charts, radiographs, or any patient information.

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role text not null check (role in ('student', 'provider', 'dental_staff')),
  office_name text,
  created_at timestamptz not null default now(),
  constraint profiles_office_length check (
    office_name is null or char_length(btrim(office_name)) between 1 and 200
  ),
  constraint profiles_office_required check (
    role = 'student'
    or office_name is not null
  )
);

comment on table public.profiles is
  'One row per member. office_name is the practice, or the school for a student. Not for patient information.';

alter table public.profiles enable row level security;

revoke all on table public.profiles from anon, authenticated;
grant select (id, role, office_name, created_at) on table public.profiles to authenticated;
grant update (office_name) on table public.profiles to authenticated;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
  on public.profiles
  for select
  to authenticated
  using (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles
  for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  meta_role text;
  meta_office text;
begin
  meta_role := lower(btrim(coalesce(new.raw_user_meta_data ->> 'role', '')));
  meta_office := nullif(btrim(coalesce(new.raw_user_meta_data ->> 'office_name', '')), '');

  if meta_role not in ('student', 'provider', 'dental_staff') then
    raise exception 'role must be student, provider, or dental_staff';
  end if;

  if meta_role <> 'student' and meta_office is null then
    raise exception 'office_name is required for this role';
  end if;

  if meta_office is not null and char_length(meta_office) > 200 then
    raise exception 'office_name is too long';
  end if;

  insert into public.profiles (id, role, office_name)
  values (new.id, meta_role, meta_office);

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('guides', 'guides', false, 52428800, array['application/pdf'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "guides_select_authenticated" on storage.objects;
create policy "guides_select_authenticated"
  on storage.objects
  for select
  to authenticated
  using (bucket_id = 'guides');

-- No insert, update, or delete policy for anon or authenticated.
-- Upload PDFs from the Supabase dashboard into the private guides bucket.
