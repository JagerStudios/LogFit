-- Consent record + read-only admin access.

-- 1. Consent: which version of the terms/privacy + health-data consent the user accepted, and when.
alter table public.profile_private
  add column consent_version int,
  add column consented_at timestamptz;
grant update (consent_version, consented_at) on public.profile_private to authenticated;

-- 2. Admins: listed by user id (never by email alone, so an email/password sign-up can't claim it).
create table private.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  added_at timestamptz not null default now()
);
revoke all on private.admins from public, anon, authenticated;

insert into private.admins (user_id)
select id from auth.users
where email = 'jagerstudios@proton.me' and raw_app_meta_data -> 'providers' ? 'google'
on conflict do nothing;

create function private.is_admin() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from private.admins where user_id = (select auth.uid())) $$;
revoke execute on function private.is_admin() from public, anon;
grant execute on function private.is_admin() to authenticated;

-- 3. Admin RPCs. Read-only; each one refuses non-admins.
create function public.admin_check() returns boolean
language sql stable security definer set search_path = ''
as $$ select private.is_admin() $$;

create function public.admin_users()
returns table (
  id uuid, email text, provider text, created_at timestamptz, last_sign_in_at timestamptz,
  username text, avatar_path text, instagram text, birth_date date,
  consent_version int, consented_at timestamptz,
  days_logged bigint, last_entry date, last_update timestamptz, friends bigint
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
  select u.id, u.email::text, (u.raw_app_meta_data ->> 'provider')::text, u.created_at, u.last_sign_in_at,
         p.username, p.avatar_path, p.instagram, pp.birth_date,
         pp.consent_version, pp.consented_at,
         (select count(*) from public.entries e where e.user_id = u.id and not e.deleted),
         (select max(e.date) from public.entries e where e.user_id = u.id and not e.deleted),
         (select max(e.updated_at) from public.entries e where e.user_id = u.id),
         (select count(*) from public.friendships f where f.status = 'accepted' and u.id in (f.requester, f.addressee))
  from auth.users u
  left join public.profiles p on p.id = u.id
  left join public.profile_private pp on pp.id = u.id
  order by u.created_at desc;
end $$;

create function public.admin_entries(target uuid)
returns setof public.entries
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query select * from public.entries where user_id = target and not deleted order by date desc;
end $$;

-- Per-day counts for the last `days` days (UTC).
create function public.admin_daily(days int default 30)
returns table (day date, signups bigint, active bigint, entries bigint)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
  select d::date,
         (select count(*) from auth.users u where u.created_at::date = d::date),
         (select count(distinct e.user_id) from public.entries e where e.updated_at::date = d::date),
         (select count(*) from public.entries e where e.date = d::date and not e.deleted)
  from generate_series(current_date - (least(greatest(days, 1), 365) - 1), current_date, interval '1 day') d
  order by 1;
end $$;

revoke execute on function public.admin_check(), public.admin_users(), public.admin_entries(uuid), public.admin_daily(int) from public, anon;
grant execute on function public.admin_check(), public.admin_users(), public.admin_entries(uuid), public.admin_daily(int) to authenticated;
