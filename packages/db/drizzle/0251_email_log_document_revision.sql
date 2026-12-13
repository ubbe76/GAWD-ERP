-- Orderbekräftelsen "ändrad sedan dess" (2026-12-13): the revision of the
-- document an e-mail was rendered from (quote / order confirmation), stamped
-- on the log row so the kundorder card can tell that the order has changed
-- since the confirmation was mailed. Null = not applicable to the document
-- type, or sent before this column existed (no "ändrad" claim then).
ALTER TABLE "email_log" ADD COLUMN "document_revision" integer;
