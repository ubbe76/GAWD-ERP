"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { apiFetch } from "../../lib/api";
import { confirmDelete } from "../../lib/confirm";
import { formatStockholmDate } from "../../lib/date";
import { apiErrorMessage } from "../../lib/errorMessages";
import { notify } from "../../lib/notice";
import { attemptText, copyText, keptText, offsiteWorks, testText, yearText } from "../../lib/offsiteBackup";
import type { OffsiteBackupStatus } from "../../lib/types";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { Field, Input } from "../ui/Field";
import { Form, FormActions, FormError, FormHint, FormNotice, FormStack } from "../ui/Form";
import { Modal } from "../ui/Modal";
import { SectionHeading } from "../ui/SectionHeading";
import { StatusPill } from "../ui/StatusPill";
import styles from "./OffsiteBackupSection.module.css";

const ELSEWHERE_URL = "/api/v1/backup/offsite/elsewhere";
const MANUAL = "/hjalp/drift-utveckling";

const saveElsewhere = (note: string) => apiFetch(ELSEWHERE_URL, { method: "PUT", body: JSON.stringify({ note }) });

// Utanför servern: how it goes with the copies the server's own script makes
// (scripts/offsite-backup.sh), as it reported it. gawd can only read the
// report — everything that is done, is done on the server. The one thing said
// here is that the copy is made in some other way.
export function OffsiteBackupSection({ status }: { status: OffsiteBackupStatus }) {
  const router = useRouter();
  const [dialog, setDialog] = useState(false);
  const { mode, findings, elsewhere } = status;
  const otherWay = (
    <button type="button" className={styles.link} onClick={() => setDialog(true)}>
      Den sköts på annat sätt…
    </button>
  );

  return (
    <Card maxWidth={640} style={{ marginBottom: 20 }}>
      <SectionHeading actions={offsiteWorks(status) && <StatusPill status="running" label="Fungerar" quiet compact />}>
        Utanför servern
      </SectionHeading>
      <FormStack>
        {findings.map((finding) => {
          const Box = finding.severity === "red" ? FormError : FormNotice;
          return (
            <Box key={finding.key}>
              <div className={styles.finding}>
                <strong>{finding.title}</strong>
                {finding.text}
              </div>
            </Box>
          );
        })}

        {mode === "script" && <ScriptState status={status} />}
        {mode === "elsewhere" && elsewhere && (
          <ElsewhereState
            elsewhere={elsewhere}
            // The confirmation is what the warning asks for.
            asked={findings.length > 0}
            onChange={() => setDialog(true)}
          />
        )}
        {mode === "none" && (
          <>
            {/* After the first week the warning says the same. */}
            {findings.length === 0 && (
              <p className={styles.text}>
                gawd känner inte till någon säkerhetskopia utanför servern. Brinner servern eller blir den stulen är allt
                borta, även bokföringen. Sätt upp kopian på servern med <code>sudo gawd extern sätt-upp</code>.
              </p>
            )}
            <div className={styles.ways}>
              <Link href={`${MANUAL}#krypterad-extern-backup-bokforingslagen`} className={styles.link}>
                Så sätter du upp kopian
              </Link>
              {otherWay}
            </div>
          </>
        )}

        <FormHint>
          Varningarna visas för administratörer under <Link href="/aviseringar">Aviseringar</Link>. De mejlas till den som
          har slagit på den dagliga sammanställningen där.
          {/* Before there is a copy the sheet would lack what it is for. */}
          {mode !== "none" && (
            <>
              {" "}
              Skriv ut <Link href={`${MANUAL}#nodbladet`}>nödbladet</Link> med <code>sudo gawd nödblad</code> och förvara det
              inlåst.
            </>
          )}
        </FormHint>
        {mode === "script" && otherWay}
      </FormStack>

      <Modal open={dialog} onClose={() => setDialog(false)} title="Kopian sköts på annat sätt">
        <ElsewhereForm
          note={elsewhere?.note ?? null}
          onClose={() => setDialog(false)}
          onSaved={() => {
            setDialog(false);
            router.refresh();
          }}
        />
      </Modal>
    </Card>
  );
}

function ScriptState({ status }: { status: OffsiteBackupStatus }) {
  const { targets, findings, years } = status;
  const test = testText(status.test);
  const kept = keptText(status.keep);
  return (
    <dl className={styles.facts}>
      <dt>Senaste kopia</dt>
      <dd>
        {targets.map((target) => {
          const attempt = attemptText(target, findings);
          return (
            <div key={target.name} className={styles.line}>
              {copyText(target)} · {target.name}
              {attempt && <p className={styles.more}>{attempt}</p>}
            </div>
          );
        })}
      </dd>
      <dt>Senaste provet</dt>
      <dd>
        {test.value}
        {test.more && <p className={styles.more}>{test.more}</p>}
      </dd>
      {kept && (
        <>
          <dt>Sparas</dt>
          <dd>{kept}</dd>
        </>
      )}
      <dt>Årsarkiv</dt>
      <dd>
        {years.map((year) => (
          <div key={`${year.label} ${year.closedAt}`} className={styles.line}>
            {year.label}: {yearText(year)}
          </div>
        ))}
        {years.length === 0 && "Inget än"}
        <p className={styles.more}>
          Årsarkivet görs natten efter att året har stängts under <Link href="/ekonomi/bokslut">Årsbokslut</Link>. Gör ni
          bokslutet i ett annat program: kör <code>sudo gawd extern arkiv &lt;år&gt;</code> när det är klart.
        </p>
      </dd>
    </dl>
  );
}

function ElsewhereState({
  elsewhere,
  asked,
  onChange,
}: {
  elsewhere: NonNullable<OffsiteBackupStatus["elsewhere"]>;
  asked: boolean;
  onChange: () => void;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(work: () => Promise<unknown>, done: string, fallback: string) {
    setBusy(true);
    setError(null);
    try {
      await work();
      notify({ message: done, tone: "success" });
      router.refresh();
    } catch (err) {
      setError(apiErrorMessage(err, fallback));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!(await confirmDelete("Ta bort uppgiften om hur säkerhetskopian sköts? Då varnar gawd tills en kopia är uppsatt."))) return;
    await run(() => apiFetch(ELSEWHERE_URL, { method: "DELETE" }), "Uppgiften är borttagen", "Kunde inte ta bort uppgiften");
  }

  return (
    <>
      {/* The warning has both how and when. */}
      {!asked && (
        <dl className={styles.facts}>
          <dt>Sköts på annat sätt</dt>
          <dd>{elsewhere.note}</dd>
          <dt>Kontrollerad</dt>
          <dd>
            {formatStockholmDate(elsewhere.checkedAt)} av {elsewhere.checkedBy}
          </dd>
        </dl>
      )}
      <FormError>{error}</FormError>
      <FormActions className={styles.actions}>
        <Button
          type="button"
          variant={asked ? "primary" : "secondary"}
          disabled={busy}
          onClick={() => void run(() => saveElsewhere(elsewhere.note), "Kontrollen är sparad", "Kunde inte spara kontrollen")}
        >
          Jag har kontrollerat den
        </Button>
        <Button type="button" variant="ghost" disabled={busy} onClick={onChange}>
          Ändra…
        </Button>
        <Button type="button" variant="danger" disabled={busy} onClick={() => void remove()}>
          Ta bort
        </Button>
      </FormActions>
    </>
  );
}

// Den sköts på annat sätt… and Ändra… (note = what stands there now).
function ElsewhereForm({ note, onClose, onSaved }: { note: string | null; onClose: () => void; onSaved: () => void }) {
  const [text, setText] = useState(note ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await saveElsewhere(text.trim());
      onSaved();
    } catch (err) {
      setError(apiErrorMessage(err, "Kunde inte spara"));
      setSaving(false);
    }
  }

  return (
    <Form onSubmit={submit}>
      <Field label="Hur" htmlFor="offsite-elsewhere-note">
        <Input id="offsite-elsewhere-note" required maxLength={200} autoFocus value={text} onChange={(e) => setText(e.target.value)} />
      </Field>
      <FormHint attached>
        Till exempel: Hyper Backup till kontoret varje natt. Är det här en provinstallation som inte behöver någon kopia
        skriver du det.
      </FormHint>
      <FormHint>
        {note === null
          ? "Då slutar gawd att bevaka den egna kopian. Går den fortfarande tar den över igen efter nästa lyckade kopia."
          : "Kopian räknas som kontrollerad i dag."}
      </FormHint>
      <FormError>{error}</FormError>
      <FormActions>
        <Button type="button" variant="secondary" onClick={onClose}>
          Avbryt
        </Button>
        <Button type="submit" disabled={saving || text.trim() === ""}>
          {saving ? "Sparar…" : "Spara"}
        </Button>
      </FormActions>
    </Form>
  );
}
