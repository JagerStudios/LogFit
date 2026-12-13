-- Username + password accounts. Supabase Auth needs an email, so these accounts get a stand-in
-- address <name>@u.jagerstudios.com. Nothing is ever mailed to it (email confirmation is off and
-- the app has no password-reset flow for these accounts).

-- Before sign-up: is this name free, both as a profile username and as a stand-in address?
create or replace function public.username_available(name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select name ~ '^[A-Za-z0-9_.]{3,20}$'
     and not exists (select 1 from public.profiles where lower(username) = lower(name))
     and not exists (select 1 from auth.users where email = lower(name) || '@u.jagerstudios.com');
$$;

-- Sign-in by username: the stand-in address of the account that has this username now (it may
-- differ from the one chosen at sign-up). Returns null for Google accounts, so no real email
-- address is ever revealed.
create or replace function public.login_email(name text) returns text
language sql stable security definer set search_path = '' as $$
  select u.email::text
    from public.profiles p
    join auth.users u on u.id = p.id
   where lower(p.username) = lower(name)
     and u.email like '%@u.jagerstudios.com';
$$;

revoke all on function public.username_available(text) from public;
revoke all on function public.login_email(text) from public;
grant execute on function public.username_available(text) to anon, authenticated;
grant execute on function public.login_email(text) to anon, authenticated;

-- A username + password sign-up passes its username as user metadata; claim it with the profile
-- row, so the account never exists without it. Google accounts still pick one in onboarding.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, username)
  values (
    new.id,
    case when new.email like '%@u.jagerstudios.com' then new.raw_user_meta_data ->> 'username' end
  );
  insert into public.profile_private (id) values (new.id);
  return new;
end;
$$;
