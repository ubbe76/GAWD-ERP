"use client";

import { MAIL_CLIENT_LABELS, MAIL_CLIENTS } from "../../lib/mailDraft";
import { FormHint, FormStack } from "../ui/Form";
import { SegmentedToggle } from "../ui/SegmentedToggle";
import { useUserPrefs } from "../UserPrefsProvider";

// Skicka e-post med, on Mina inställningar: saved at once, like the choices
// of the user menu.
export function MailClientSetting() {
  const { mailClient, setMailClient } = useUserPrefs();
  return (
    <FormStack>
      <div>
        <SegmentedToggle
          ariaLabel="Skicka e-post med"
          value={mailClient}
          onChange={setMailClient}
          options={MAIL_CLIENTS.map((value) => ({ value, label: MAIL_CLIENT_LABELS[value] }))}
        />
      </div>
      <FormHint attached>
        Valet avgör vilken knapp som står först när du skickar ett dokument. Den andra finns alltid bredvid. Väljer du ditt eget program
        gör gawd mejlet klart med text och bilagor, och du öppnar och skickar det från Outlook eller Apple Mail.
      </FormHint>
    </FormStack>
  );
}
