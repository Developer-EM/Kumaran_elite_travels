-- Two-factor authentication in the database, and indexes for the public pages.
-- Run once in the Supabase SQL editor; running it again changes nothing. The website works before
-- and after it.

-- Stops here, with nothing changed, if this role may not read the table the function below needs.
do $$ begin perform 1 from auth.mfa_factors limit 1; end $$;

-- An administrator who has switched on two-factor authentication counts as one only after entering
-- the code (session level aal2). Without this, someone with just the password could skip the
-- website's login page and call the Supabase API directly.
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admin_users where user_id = auth.uid())
     and (
       coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
       or not exists (select 1 from auth.mfa_factors where user_id = auth.uid() and status = 'verified')
     );
$$;

-- Published rows in display order, as the public pages read them. (The slug columns already have
-- an index through their unique constraint.)
do $$
declare t text;
begin
  foreach t in array array['services','packages','vehicles','places','gallery_items','testimonials']
  loop
    execute format('create index if not exists %I on public.%I (is_published, sort_order)', t || '_published_order_idx', t);
  end loop;
end $$;
