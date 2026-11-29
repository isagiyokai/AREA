-- Client roles do not need DDL-adjacent table privileges.
-- RLS does not apply to TRUNCATE, so keep this outside client grants.
revoke truncate, references, trigger
on all tables in schema public
from anon, authenticated;
