-- 1. Usernames keep the case people type, but stay unique regardless of case ("Kaan" blocks "kaan").
alter table public.profiles drop constraint profiles_username_check;
alter table public.profiles add constraint profiles_username_check check (username ~ '^[A-Za-z0-9_.]{3,20}$');
create unique index profiles_username_lower on public.profiles (lower(username));

-- 2. One person's logged days, newest first, for their profile. security invoker: entries/likes RLS
--    decide what comes back, so this only shows your own days and accepted friends' days.
create function public.user_log(target uuid, before date default null, lim int default 30)
returns table (
  user_id uuid, username text, avatar_path text, date date,
  weight_kg numeric, kcal integer, steps integer, sport text, sport_name text, sport_minutes integer,
  updated_at timestamptz, likes bigint, liked boolean
)
language sql stable security invoker set search_path = ''
as $$
  select e.user_id, p.username, p.avatar_path, e.date,
         e.weight_kg, e.kcal, e.steps, e.sport, e.sport_name, e.sport_minutes, e.updated_at,
         (select count(*) from public.likes l where l.entry_user = e.user_id and l.entry_date = e.date),
         exists (select 1 from public.likes l where l.entry_user = e.user_id and l.entry_date = e.date and l.liker = (select auth.uid()))
  from public.entries e
  join public.profiles p on p.id = e.user_id
  where e.user_id = user_log.target
    and not e.deleted
    and (e.weight_kg is not null or e.kcal is not null or e.steps is not null or e.sport in ('weights', 'other'))
    and (user_log.before is null or e.date < user_log.before)
  order by e.date desc
  limit least(greatest(user_log.lim, 1), 100)
$$;
revoke execute on function public.user_log(uuid, date, int) from public, anon;
grant execute on function public.user_log(uuid, date, int) to authenticated;

-- 3. Admin actions. Each refuses non-admins; admins are listed by user id in private.admins.
create function public.admin_delete_user(target uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not private.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if target = (select auth.uid()) then raise exception 'admins cannot delete their own account here' using errcode = '42501'; end if;
  -- Cascades to profile, entries, friendships and likes.
  delete from auth.users where id = target;
end $$;

-- Tombstones the day (values cleared) so the owner's devices drop it on their next sync.
create function public.admin_delete_entry(target uuid, day date) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not private.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.entries
     set deleted = true, weight_kg = null, kcal = null, steps = null, sport = null, sport_name = null, sport_minutes = null
   where user_id = target and date = day;
end $$;

revoke execute on function public.admin_delete_user(uuid), public.admin_delete_entry(uuid, date) from public, anon;
grant execute on function public.admin_delete_user(uuid), public.admin_delete_entry(uuid, date) to authenticated;

-- Admins may remove any avatar file (used before deleting an account).
create policy "admins delete avatars" on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and private.is_admin());
