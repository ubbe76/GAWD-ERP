"use client";

import { useState } from "react";
import { Button } from "../ui/Button";
import { Modal } from "../ui/Modal";
import { useCan } from "../PermissionsProvider";
import type { CompanyRegisterCompany } from "../../lib/companyRegister";
import { CompanySearch, type CompanyOnCard } from "./CompanySearch";

// Slå upp at the card's Organisationsnummer: who has the number according
// to SCB, held against the card. Without a number the name is searched. The
// numbers may be taken over into the form; name and address are only shown.
export function CompanyLookupButton({ onCard, onUse }: { onCard: CompanyOnCard; onUse: (company: CompanyRegisterCompany) => void }) {
  const can = useCan();
  const [open, setOpen] = useState(false);
  if (!can(["forsaljning", "inkop"])) return null;
  return (
    <>
      <Button type="button" variant="secondary" onClick={() => setOpen(true)}>
        Slå upp
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Slå upp i företagsregistret" portal>
        {open && (
          <CompanySearch
            label="Sök i SCB:s företagsregister"
            initialQuery={onCard.orgNumber.trim() || onCard.name}
            onCard={onCard}
            use={{ label: "Använd numren", onUse }}
          />
        )}
      </Modal>
    </>
  );
}
