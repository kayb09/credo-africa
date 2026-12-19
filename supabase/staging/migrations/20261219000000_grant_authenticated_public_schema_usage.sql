-- Staging baseline revokes public schema usage from authenticated; restore only schema traversal.
-- Table access remains controlled by explicit grants and RLS policies in subsequent migrations.
GRANT USAGE ON SCHEMA public TO authenticated;
