"use client";

import { Select } from "./ui/Field";
import { useThemeBoot } from "./ThemeBootProvider";

// The theme list, grouped by light and dark with the company's own themes
// last. Hidden when the administrator has locked the choice. The current
// theme and the choice itself live in ThemeBootProvider, which also
// re-applies the rule when the boot data changes — so this control always
// shows what <html> has.
//
// browserOnly (the login page): the choice is kept in this browser only —
// there is no signed-in user to save it on. After a login the user's own
// saved choice, if any, takes over (selectTheme).
export function ThemeToggle({ browserOnly = false }: { browserOnly?: boolean }) {
  const { boot, theme, choose } = useThemeBoot();

  if (boot.locked) return null;

  const groups = [
    { label: "Ljusa", themes: boot.themes.filter((t) => t.builtIn && t.scheme === "light") },
    { label: "Mörka", themes: boot.themes.filter((t) => t.builtIn && t.scheme === "dark") },
    { label: "Egna", themes: boot.themes.filter((t) => !t.builtIn) },
  ].filter((group) => group.themes.length > 0);

  return (
    <Select aria-label="Tema" value={theme ?? ""} onChange={(e) => choose(e.target.value, { browserOnly })} size="md">
      {/* Until the provider's first effect has read this browser's choice the
          list is empty — the default would otherwise show for a moment before
          the stored theme. */}
      {theme === null && <option value="" />}
      {groups.map((group) => (
        <optgroup key={group.label} label={group.label}>
          {group.themes.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </optgroup>
      ))}
    </Select>
  );
}
