-- Self-service account deletion (Play Store requirement).
-- Deleting the auth user cascades to profiles, private_profiles, consent, entries, friendships and likes.
-- The avatar file is removed by the app through the Storage API before this runs, because Storage
-- does not allow deleting objects with SQL.

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  delete from auth.users where id = me;
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
