"use client";

import { useState, type FormEvent } from "react";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { Field, Input } from "../ui/Field";
import { Form, FormActions, FormError, FormHint, FormSaved } from "../ui/Form";
import { SectionHeading } from "../ui/SectionHeading";
import { CompanySearch } from "../partners/CompanySearch";
import { apiFetch } from "../../lib/api";
import { apiErrorMessage } from "../../lib/errorMessages";
import { confirmDialog } from "../../lib/confirm";

export function CompanyRegisterSettingsForm({ initial }: { initial: { apiKeySet: boolean } }) {
  const [apiKeySet, setApiKeySet] = useState(initial.apiKeySet);
  const [apiKey, setApiKey] = useState("");
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function patch(value: string | null) {
    setError(null);
    setSaved(false);
    setPending(true);
    try {
      const updated = await apiFetch<{ apiKeySet: boolean }>("/api/v1/company-register-settings", {
        method: "PATCH",
        body: JSON.stringify({ apiKey: value }),
      });
      setApiKeySet(updated.apiKeySet);
      setApiKey("");
      setSaved(true);
    } catch (err) {
      setError(apiErrorMessage(err, "Kunde inte spara nyckeln"));
    } finally {
      setPending(false);
    }
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (apiKey.trim() !== "") await patch(apiKey.trim());
  }

  async function removeKey() {
    if (await confirmDialog("Ta bort nyckeln till SCB? Då går det inte att söka i företagsregistret.", { confirmLabel: "Ta bort", danger: true })) {
      await patch(null);
    }
  }

  return (
    <>
      <Card maxWidth={620}>
        <Form onSubmit={save}>
          <FormError>{error}</FormError>
          <FormHint>
            Med en nyckel från SCB kan du söka företag på namn eller organisationsnummer när du lägger upp en kund eller leverantör, och
            kontrollera uppgifterna på korten. Nyckeln är gratis. Du ansöker med BankID på{" "}
            <a href="https://registreraafr.scb.se/" target="_blank" rel="noopener noreferrer">
              registreraafr.scb.se
            </a>{" "}
            och får den med e-post. Texten du söker på skickas till SCB, inget annat.
          </FormHint>
          <Field label="API-nyckel (SCB)" htmlFor="companyRegisterApiKey">
            <Input
              id="companyRegisterApiKey"
              type="password"
              autoComplete="off"
              maxLength={200}
              placeholder={apiKeySet ? "Nyckel sparad — skriv en ny för att byta" : "Ingen nyckel"}
              value={apiKey}
              onChange={(e) => {
                setSaved(false);
                setApiKey(e.target.value);
              }}
            />
            <FormHint>Nyckeln visas aldrig igen efter att den sparats.</FormHint>
          </Field>
          <FormActions>
            <Button type="submit" variant="primary" disabled={pending || apiKey.trim() === ""}>
              {pending ? "Sparar…" : "Spara"}
            </Button>
            {apiKeySet && (
              <Button type="button" variant="ghost" disabled={pending} onClick={removeKey}>
                Ta bort nyckel
              </Button>
            )}
            {saved && <FormSaved>Sparat</FormSaved>}
          </FormActions>
        </Form>
      </Card>
      {apiKeySet && (
        <>
          <SectionHeading spaced>Prova</SectionHeading>
          <Card maxWidth={620}>
            <CompanySearch label="Sök i SCB:s företagsregister" />
          </Card>
        </>
      )}
    </>
  );
}
