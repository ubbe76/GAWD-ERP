"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "../ui/Button";
import { Field, Input } from "../ui/Field";
import { FormActions, FormError, FormHint, FormNotice, FormStack } from "../ui/Form";
import { StatusDot } from "../ui/StatusPill";
import { apiFetch } from "../../lib/api";
import { apiErrorMessage } from "../../lib/errorMessages";
import {
  COMPARISON_LABELS,
  addressText,
  compareAddresses,
  compareNames,
  compareNumbers,
  type CompanyRegisterAnswer,
  type CompanyRegisterCompany,
  type Comparison,
  type PostalAddress,
} from "../../lib/companyRegister";
import styles from "./CompanySearch.module.css";

// What the card says, to hold the register's answer against.
export interface CompanyOnCard {
  name: string;
  orgNumber: string;
  vatNumber: string;
  addresses: PostalAddress[];
}

interface CompanySearchProps {
  label: string;
  // Searched at once (the card's Slå upp).
  initialQuery?: string;
  onCard?: CompanyOnCard;
  // Without it the answer is only shown (System → Företagsregistret).
  use?: { label: string; onUse: (company: CompanyRegisterCompany) => void };
}

// A search in SCB:s företagsregister by name or organisationsnummer. Lives
// inside other forms, so nothing here submits and nothing typed here counts as
// a change of the form around it.
export function CompanySearch({ label, initialQuery = "", onCard, use }: CompanySearchProps) {
  const [query, setQuery] = useState(initialQuery);
  const [answer, setAnswer] = useState<CompanyRegisterAnswer | null>(null);
  const [company, setCompany] = useState<CompanyRegisterCompany | null>(null);
  const [used, setUsed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  // Only the latest request may show its answer.
  const sequence = useRef(0);

  async function ask<T>(path: string, body: Record<string, string>, show: (result: T) => void) {
    const mine = ++sequence.current;
    setError(null);
    setUsed(false);
    setPending(true);
    try {
      const result = await apiFetch<T>(path, { method: "POST", body: JSON.stringify(body) });
      if (mine === sequence.current) show(result);
    } catch (err) {
      if (mine === sequence.current) setError(apiErrorMessage(err, "Kunde inte söka i företagsregistret"));
    } finally {
      if (mine === sequence.current) setPending(false);
    }
  }

  function search(text: string) {
    if (text.trim().length < 2) return;
    setAnswer(null);
    setCompany(null);
    void ask<CompanyRegisterAnswer>("/api/v1/company-register/search", { q: text.trim() }, (result) => {
      setAnswer(result);
      setCompany(result.company);
    });
  }

  // Once, when opened.
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    search(initialQuery);
  }, []);

  const nothingFound = answer?.configured && !answer.numberError && !answer.company && answer.hits.length === 0;

  // On a card that already has the numbers there is nothing to take over.
  const numbersOnCard =
    company &&
    onCard &&
    compareNumbers(onCard.orgNumber, company.orgNumber) === "same" &&
    (company.vatNumber === null || compareNumbers(onCard.vatNumber, company.vatNumber) === "same");
  const offered = numbersOnCard ? undefined : use;

  return (
    <div onChange={(e) => e.stopPropagation()}>
      <FormStack>
        <Field label={label} htmlFor="companySearch">
          <div className={styles.inputRow}>
            <Input
              id="companySearch"
              autoComplete="off"
              maxLength={200}
              placeholder="Namn eller organisationsnummer"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                e.preventDefault();
                search(query);
              }}
            />
            <Button type="button" variant="secondary" disabled={pending || query.trim().length < 2} onClick={() => search(query)}>
              {pending ? "Söker…" : "Sök"}
            </Button>
          </div>
        </Field>

        <div aria-live="polite">
          <FormStack>
            <FormError>{error ?? answer?.numberError}</FormError>
            {answer && !answer.configured && !answer.numberError && (
              <FormHint>
                {answer.orgNumber && `Kontrollsiffran i ${answer.orgNumber} stämmer, så numret är rätt uppbyggt. `}
                För att se vilket företag det är behövs en nyckel till SCB:s företagsregister. En administratör lägger in den under System
                → Företagsregistret.
              </FormHint>
            )}
            {nothingFound && (
              <FormHint>
                {answer.orgNumber
                  ? `Inget företag i SCB:s register har numret ${answer.orgNumber}.`
                  : "Inget företag i SCB:s register har ett namn som börjar så. Prova med färre ord eller med organisationsnumret."}
              </FormHint>
            )}

            {answer && !company && answer.hits.length > 0 && (
              <>
                <ul className={styles.hits} aria-label="Träffar">
                  {answer.hits.map((hit) => (
                    <li key={hit.registerId}>
                      <button
                        type="button"
                        className={styles.hit}
                        disabled={pending}
                        onClick={() => void ask<CompanyRegisterCompany>("/api/v1/company-register/company", { number: hit.registerId }, setCompany)}
                      >
                        <span className={styles.hitName}>{hit.name}</span>
                        {[hit.orgNumber, hit.city, hit.active ? null : "inte verksamt"].filter(Boolean).join(" · ")}
                      </button>
                    </li>
                  ))}
                </ul>
                {answer.more && <FormHint>Fler företag har ett namn som börjar så. Skriv mer av namnet för att hitta rätt.</FormHint>}
              </>
            )}

            {company && (
              <div className={styles.company}>
                {company.warnings.map((warning) => (
                  <FormNotice key={warning}>{warning}</FormNotice>
                ))}
                <CompanyFacts company={company} onCard={onCard} />
                {(offered || answer?.hits.length !== 0) && (
                  <FormActions>
                    {offered && (
                      <Button
                        type="button"
                        variant="secondary"
                        disabled={used}
                        onClick={() => {
                          offered.onUse(company);
                          setUsed(true);
                        }}
                      >
                        {used ? "Ifyllt" : offered.label}
                      </Button>
                    )}
                    {answer?.hits.length !== 0 && (
                      <Button type="button" variant="ghost" onClick={() => setCompany(null)}>
                        Tillbaka till träffarna
                      </Button>
                    )}
                  </FormActions>
                )}
              </div>
            )}
          </FormStack>
        </div>
      </FormStack>
    </div>
  );
}

function CompanyFacts({ company, onCard }: { company: CompanyRegisterCompany; onCard?: CompanyOnCard }) {
  const address = addressText(company);
  const cardAddress = onCard?.addresses.map(addressText).find((text) => text !== "") ?? "";
  return (
    <dl className={styles.facts}>
      <Fact label="Namn" value={company.name} comparison={onCard && compareNames(onCard.name, company.name)} card={onCard?.name} />
      <Fact
        label="Organisationsnummer"
        value={company.orgNumber}
        comparison={onCard && compareNumbers(onCard.orgNumber, company.orgNumber)}
        card={onCard?.orgNumber}
      />
      {address && (
        <Fact label="Postadress" value={address} comparison={onCard && compareAddresses(onCard.addresses, company)} card={cardAddress} />
      )}
      <Fact
        label="Momsregistrerat"
        value={company.vatNumber ? `Ja, ${company.vatNumber}` : "Nej"}
        comparison={onCard && company.vatNumber ? compareNumbers(onCard.vatNumber, company.vatNumber) : undefined}
        card={onCard?.vatNumber}
      />
      <Fact label="Registrerat för F-skatt" value={company.fSkatt ? "Ja" : "Nej"} />
    </dl>
  );
}

const DOTS = { same: "running", different: "delayed", missing: "draft" } as const satisfies Record<Comparison, string>;

function Fact({ label, value, comparison, card }: { label: string; value: string; comparison?: Comparison; card?: string }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd className={styles.fact}>
        <span>{value}</span>
        {comparison && <StatusDot status={DOTS[comparison]} label={COMPARISON_LABELS[comparison]} />}
        {comparison === "different" && <span className={styles.onCard}>På kortet: {card}</span>}
      </dd>
    </div>
  );
}

// Whether a key is saved — without one the new-partner forms do not offer the
// search.
export function useCompanyRegister(): boolean {
  const [configured, setConfigured] = useState(false);
  useEffect(() => {
    let current = true;
    apiFetch<{ configured: boolean }>("/api/v1/company-register")
      .then((status) => current && setConfigured(status.configured))
      .catch(() => {});
    return () => {
      current = false;
    };
  }, []);
  return configured;
}
