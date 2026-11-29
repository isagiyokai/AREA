-- Prevent future tables created by the postgres migration role from
-- inheriting TRUNCATE, REFERENCES, or TRIGGER for client API roles.
alter default privileges for role postgres in schema public
revoke truncate, references, trigger on tables from anon, authenticated;
