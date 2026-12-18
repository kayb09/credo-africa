-- Disposable local Supabase tenant for PostgreSQL 17 stock concurrency tests.
BEGIN;

INSERT INTO auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) VALUES (
  'a0000000-0000-4000-8000-00000000000a',
  'authenticated','authenticated','stock-concurrency@example.invalid','',
  pg_catalog.now(),'{"provider":"email","providers":["email"]}'::jsonb,'{}'::jsonb,
  pg_catalog.now(),pg_catalog.now()
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.owners (id, phone, full_name, auth_user_id)
VALUES (
  'a1000000-0000-4000-8000-00000000000a',
  NULL,
  'Stock concurrency CI',
  'a0000000-0000-4000-8000-00000000000a'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.businesses (id, owner_id, business_name, business_type, location, monthly_revenue)
VALUES (
  'aaaaaaaa-0000-0000-0000-00000000000a',
  'a1000000-0000-4000-8000-00000000000a',
  'Stock concurrency CI business',
  'retail',
  'Isolated CI',
  0
)
ON CONFLICT (id) DO NOTHING;

COMMIT;
