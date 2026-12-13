-- Stämpelterminalen på telefonen (2026-12-13, the user's choice): "Får öppna
-- stämpelterminalen på telefonen" per account. Until now the stamp terminal —
-- närvaro included — never opened on a phone; with this on it does, from a
-- Stämpelterminal tile under Stämpla on the mobile start, without Öppna hela
-- Nav. Off for every account (nothing changes until an admin ticks it under
-- System → Användare). The web enforces it; the API's rules are the same on
-- every device.
ALTER TABLE "users" ADD COLUMN "terminal_on_phone" boolean DEFAULT false NOT NULL;
