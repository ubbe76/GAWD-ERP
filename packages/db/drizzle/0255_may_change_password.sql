-- Får byta sitt lösenord (2026-12-16, the user: the demo's visitor account
-- must not be able to change its password — one visitor could lock out the
-- rest). Per account under System → Användare, on for every account (nothing
-- changes until an admin unticks it). Without it POST /me/password answers
-- 403 password-change-not-allowed and Mina inställningar shows no Byt
-- lösenord; an admin's Nytt lösenord still works.
ALTER TABLE "users" ADD COLUMN "may_change_password" boolean DEFAULT true NOT NULL;
