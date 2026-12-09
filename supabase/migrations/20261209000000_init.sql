-- LogFit schema: profiles, private profile fields, daily entries, friendships, avatars.
-- Visibility rules:
--   * profiles (username, avatar, instagram): readable by any signed-in user (needed for friend search)
--   * profile_private (birth date): owner only
--   * entries: owner + accepted friends
--   * friendships: the two people involved

-- ---------------------------------------------------------------- profiles
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  username    text unique check (username ~ '^[a-z0-9_.]{3,20}$'),
  avatar_path text,
  instagram   text check (instagram ~ '^[A-Za-z0-9_.]{1,30}$'),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.profile_private (
  id         uuid primary key references auth.users (id) on delete cascade,
  birth_date date check (birth_date between '1900-01-01' and current_date)
);

-- Every new auth user gets empty profile rows; the app asks for username etc. right after sign-up.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id);
  insert into public.profile_private (id) values (new.id);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------- entries
create table public.entries (
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date          date not null,
  weight_kg     numeric(5, 1) check (weight_kg > 0 and weight_kg < 1000),
  kcal          integer check (kcal >= 0 and kcal < 100000),
  steps         integer check (steps >= 0 and steps < 1000000),
  sport         text check (sport in ('none', 'weights', 'other')),
  sport_name    text check (char_length(sport_name) <= 40),
  sport_minutes integer check (sport_minutes > 0 and sport_minutes < 1440),
  -- Deletions are kept as tombstones so other devices learn about them when syncing.
  deleted       boolean not null default false,
  updated_at    timestamptz not null default now(),
  primary key (user_id, date)
);

create index entries_user_updated on public.entries (user_id, updated_at);

-- ---------------------------------------------------------------- friendships
create table public.friendships (
  requester  uuid not null default auth.uid() references auth.users (id) on delete cascade,
  addressee  uuid not null references auth.users (id) on delete cascade,
  status     text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  primary key (requester, addressee),
  check (requester <> addressee)
);

-- One relationship per pair, whichever side asked first.
create unique index friendships_pair on public.friendships (least(requester, addressee), greatest(requester, addressee));
create index friendships_addressee on public.friendships (addressee);

create function public.are_friends(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.friendships f
    where f.status = 'accepted'
      and ((f.requester = a and f.addressee = b) or (f.requester = b and f.addressee = a))
  );
$$;

-- ---------------------------------------------------------------- updated_at
create function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();
create trigger entries_touch before insert or update on public.entries
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------- row level security
alter table public.profiles        enable row level security;
alter table public.profile_private enable row level security;
alter table public.entries         enable row level security;
alter table public.friendships     enable row level security;

create policy "signed-in users read profiles" on public.profiles
  for select to authenticated using (true);
create policy "owner updates profile" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "owner reads private" on public.profile_private
  for select to authenticated using (id = (select auth.uid()));
create policy "owner updates private" on public.profile_private
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "owner and friends read entries" on public.entries
  for select to authenticated
  using (user_id = (select auth.uid()) or public.are_friends((select auth.uid()), user_id));
create policy "owner inserts entries" on public.entries
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "owner updates entries" on public.entries
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "parties read friendships" on public.friendships
  for select to authenticated
  using ((select auth.uid()) in (requester, addressee));
create policy "send request" on public.friendships
  for insert to authenticated
  with check (requester = (select auth.uid()) and status = 'pending');
create policy "addressee accepts" on public.friendships
  for update to authenticated
  using (addressee = (select auth.uid()))
  with check (addressee = (select auth.uid()) and status = 'accepted');
create policy "either side removes" on public.friendships
  for delete to authenticated
  using ((select auth.uid()) in (requester, addressee));

-- ---------------------------------------------------------------- avatars (Storage)
-- Public bucket: files are served by URL; only the owner can write under "<user id>/".
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 1048576, array['image/jpeg', 'image/png', 'image/webp']);

create policy "owner uploads avatar" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "owner replaces avatar" on storage.objects
  for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "owner deletes avatar" on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ---------------------------------------------------------------- column-level guards
-- Without this, the addressee could rewrite `requester` while accepting and befriend anyone.
revoke update on public.friendships from authenticated, anon;
grant update (status) on public.friendships to authenticated;

revoke update on public.profiles from authenticated, anon;
grant update (username, avatar_path, instagram) on public.profiles to authenticated;

revoke update on public.profile_private from authenticated, anon;
grant update (birth_date) on public.profile_private to authenticated;

-- Helper is for policies / signed-in users only.
revoke execute on function public.are_friends(uuid, uuid) from public, anon;
grant execute on function public.are_friends(uuid, uuid) to authenticated;
