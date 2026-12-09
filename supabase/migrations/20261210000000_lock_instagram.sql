-- Apply after v1.2.0 ships: older apps (v1.1.x) still select profiles.instagram directly.
revoke select on public.profiles from authenticated, anon;
grant select (id, username, avatar_path, created_at, updated_at) on public.profiles to authenticated;
