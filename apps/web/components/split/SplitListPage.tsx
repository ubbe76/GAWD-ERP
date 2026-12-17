import { AppShell } from "../AppShell";
import { listPinned } from "../../lib/listViewServer";
import { SplitEmpty, SplitView } from "./SplitView";

// A function's list page in its list view (Lista och kort): the narrow list
// and an empty card area — nothing of the wide table is fetched.
export async function SplitListPage({ list }: { list: string }) {
  return (
    <AppShell>
      <SplitView list={list} pinned={await listPinned(list)}>
        <SplitEmpty list={list} />
      </SplitView>
    </AppShell>
  );
}
