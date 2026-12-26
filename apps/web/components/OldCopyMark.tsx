import { OLD_COPY, OLD_COPY_NOTE } from "../lib/oldCopy";
import styles from "./OldCopyMark.module.css";

// An old copy opened beside gawd (`gawd titta`) looks exactly like gawd, so
// every page has a frame and a note that say what it is — the login, the
// terminal and /mobil too, therefore in app/layout.tsx. data-app-chrome: a
// page in a tab leaves them to the window around it.
export function OldCopyMark() {
  if (!OLD_COPY) return null;
  return (
    <>
      <div className={styles.frame} data-app-chrome="" />
      <div className={styles.note} data-app-chrome="">
        {OLD_COPY_NOTE}
      </div>
    </>
  );
}
