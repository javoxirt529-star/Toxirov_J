-- =====================================================================
-- PUSHUP LEGENDS — Phase 29: Transfer Admin Owner Lock
-- Replaces javoxirt529@gmail.com with javoxirt524@gmail.com ONLY.
-- 100% IDEMPOTENT & NON-DESTRUCTIVE.
-- Run in Supabase SQL Editor.
-- =====================================================================

-- 1. Update server-side owner check helper
create or replace function public.is_caller_admin()
returns boolean
language sql
security definer
set search_path = public, auth
as $$
  select coalesce(
    (
      select (p.is_admin = true and lower(coalesce(u.email, '')) = 'javoxirt524@gmail.com')
      from public.profiles p
      join auth.users u on u.id = p.id
      where p.id = auth.uid()
    ),
    false
  );
$$;
revoke execute on function public.is_caller_admin() from public, anon;
grant execute on function public.is_caller_admin() to authenticated;

-- 2. Revoke admin flag from previous owner email
update public.profiles p
   set is_admin = false
  from auth.users u
 where u.id = p.id
   and lower(coalesce(u.email, '')) = 'javoxirt529@gmail.com';

-- 3. Grant admin flag to new owner email (if already registered in auth.users)
update public.profiles p
   set is_admin = true
  from auth.users u
 where u.id = p.id
   and lower(coalesce(u.email, '')) = 'javoxirt524@gmail.com';
