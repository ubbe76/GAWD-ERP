"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "../../components/ui/Button";
import { Field, Input } from "../../components/ui/Field";
import { Wordmark } from "../../components/ui/Wordmark";
import { ThemeToggle } from "../../components/ThemeToggle";
import { login } from "../../lib/api";
import { apiErrorMessage } from "../../lib/errorMessages";
import styles from "./page.module.css";
import { Form, FormError } from "../../components/ui/Form";

// copyLogin: this is an old copy (`gawd titta`), and the only account that gets in
// there. It is filled in, and the browser is not asked to fill in or keep the
// person's own: they belong to gawd, which may be on the same host.
export function LoginForm({ copyLogin }: { copyLogin?: string }) {
  const router = useRouter();
  const [email, setEmail] = useState(copyLogin ?? "");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      await login(email, password);
      router.push("/");
      router.refresh();
    } catch (err) {
      setError(apiErrorMessage(err, "Inloggningen misslyckades"));
      setPending(false);
    }
  }

  return (
    <div className={styles.wrapper}>
      <div className={styles.card}>
        <div className={styles.wordmarkRow}>
          <Wordmark height={44} />
        </div>
        <div className={styles.subtitle}>
          {copyLogin
            ? "Det här är en gammal kopia. Dina vanliga uppgifter gäller inte här. Logga in med e-posten och lösenordet som visas i terminalfönstret där kopian öppnades."
            : "Logga in för att fortsätta"}
        </div>

        <Form onSubmit={handleSubmit}>
          <FormError>{error}</FormError>

          <Field label="E-post" htmlFor="email">
            <Input
              id="email"
              type="email"
              autoComplete={copyLogin ? "off" : "username"}
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>

          <Field label="Lösenord" htmlFor="password">
            <Input
              id="password"
              type="password"
              autoComplete={copyLogin ? "off" : "current-password"}
              autoFocus={copyLogin !== undefined}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>

          <Button type="submit" variant="primary" className={styles.submit} disabled={pending}>
            {pending ? "Loggar in…" : "Logga in"}
          </Button>
        </Form>
      </div>
      {/* The colour theme before anyone has logged in: kept in this browser
          only, hidden when the administrator has locked the theme. */}
      <div className={styles.theme}>
        <ThemeToggle browserOnly />
      </div>
    </div>
  );
}
