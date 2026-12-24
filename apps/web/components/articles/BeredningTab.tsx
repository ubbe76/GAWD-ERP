"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "../../lib/api";
import { formatQuantity } from "../../lib/format";
import { DrawingsPanel } from "./RevisionerTab";
import { SectionHeading } from "../ui/SectionHeading";
import { BeredningView } from "./BeredningView";
import { BeredningFacts } from "./BeredningFacts";
import { articleTypesInTree } from "../../lib/beredning";
import {
  ARTICLE_TYPE_LABELS,
  type Article,
  type ArticleDrawing,
  type ArticleGroup,
  type BomComponent,
  type BomTreeNode,
  type RoutingOperation,
  type WorkCenter,
} from "../../lib/types";
import styles from "./Beredning.module.css";

interface BeredningTabProps {
  article: Article;
  tree: BomTreeNode;
  initialBom: BomComponent[];
  initialRouting: RoutingOperation[];
  workCenters: WorkCenter[];
  groups: ArticleGroup[];
}

interface SelectedArticle {
  articleId: string;
  articleNumber: string;
  name: string;
  isPhantom: boolean;
}

function treeContains(node: BomTreeNode, articleId: string): boolean {
  if (node.articleId === articleId) return true;
  return node.children.some((child) => treeContains(child, articleId));
}

// The article type is in the type face (2026-12-17, användarens val A of
// five mock-ups): Tillverkad in bold, Köpt in normal weight and grey, Tjänst
// grey and italic. Children hang off guide lines and long names wrap rather
// than being cut (the user: "lite svårläst").
function TreeNode({
  node,
  selectedId,
  onSelect,
}: {
  node: BomTreeNode;
  selectedId: string;
  onSelect: (node: BomTreeNode) => void;
}) {
  const active = node.articleId === selectedId;
  return (
    <div className={styles.treeItem}>
      <button
        type="button"
        className={styles.treeNode}
        data-active={active}
        data-type={node.type}
        aria-current={active ? "true" : undefined}
        title={ARTICLE_TYPE_LABELS[node.type]}
        onClick={() => onSelect(node)}
      >
        <span className={styles.treeText}>
          <span className={styles.treeNumber}>{node.articleNumber}</span> <span>{node.name}</span>
          <span className={styles.srOnly}>, {ARTICLE_TYPE_LABELS[node.type].toLowerCase()}</span>
          {node.isPhantom && <span className={styles.treeBadge}>Fantom</span>}
          {node.costingOnly && <span className={styles.treeBadge}>Kalkyl</span>}
        </span>
        {node.quantity !== null && <span className={styles.treeQty}>× {formatQuantity(node.quantity)}</span>}
      </button>
      {node.children.length > 0 && (
        <div className={styles.treeChildren}>
          {node.children.map((child) => (
            <TreeNode key={child.bomRowId ?? child.articleId} node={child} selectedId={selectedId} onSelect={onSelect} />
          ))}
        </div>
      )}
    </div>
  );
}

// Beredning (Monitor G5 term): structure + operations for the article in one
// view. The tree on the left shows the whole BOM; clicking a node makes it
// the active article, whose facts, Operationer and Material (two tables,
// 2026-12-17) and Ritningar och filer are on the right.
export function BeredningTab({
  article,
  tree,
  initialBom,
  initialRouting,
  workCenters,
  groups,
}: BeredningTabProps) {
  const router = useRouter();

  const [selected, setSelected] = useState<SelectedArticle>({
    articleId: article.id,
    articleNumber: article.articleNumber,
    name: article.name,
    isPhantom: article.isPhantom,
  });
  // The selected article's drawings, as the Ritningar och filer panel last
  // read them — the facts show their active revisions.
  const [drawings, setDrawings] = useState<ArticleDrawing[] | null>(null);
  // null while the selected article's data is being fetched.
  const [data, setData] = useState<{ bom: BomComponent[]; routing: RoutingOperation[] } | null>({
    bom: initialBom,
    routing: initialRouting,
  });
  // Bumped after every mutation so the effect refetches the selected
  // article's data; router.refresh() re-renders the tree from the server.
  const [version, setVersion] = useState(0);
  // Bumped when a file was uploaded outside the panel Ritningar och filer.
  const [filesVersion, setFilesVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      apiFetch<BomComponent[]>(`/api/v1/articles/${selected.articleId}/bom`),
      apiFetch<RoutingOperation[]>(`/api/v1/articles/${selected.articleId}/routing`),
    ])
      .then(([bom, routing]) => {
        if (!cancelled) setData({ bom, routing });
      })
      .catch(() => {
        // Keep whatever is shown; the sections surface errors on mutation.
      });
    return () => {
      cancelled = true;
    };
  }, [selected.articleId, version]);

  // If the selected article was removed from the structure (its row deleted),
  // fall back to the root article rather than pointing outside the tree.
  useEffect(() => {
    if (!treeContains(tree, selected.articleId)) {
      setSelected({
        articleId: article.id,
        articleNumber: article.articleNumber,
        name: article.name,
        isPhantom: article.isPhantom,
      });
      setData(null);
      setDrawings(null);
    }
  }, [tree, selected.articleId, article.id, article.articleNumber, article.name, article.isPhantom]);

  function handleSelect(node: BomTreeNode) {
    if (node.articleId === selected.articleId) return;
    setSelected({ articleId: node.articleId, articleNumber: node.articleNumber, name: node.name, isPhantom: node.isPhantom });
    setData(null);
    setDrawings(null);
  }

  function handleChanged() {
    setVersion((v) => v + 1);
    router.refresh();
  }

  return (
    <div className={styles.layout}>
      <div>
        <SectionHeading>Artikelträd</SectionHeading>
        <div className={styles.treePanel}>
          <TreeNode node={tree} selectedId={selected.articleId} onSelect={handleSelect} />
          <ul className={styles.treeLegend} aria-hidden="true">
            {articleTypesInTree(tree).map((type) => (
              <li key={type} data-type={type}>
                {ARTICLE_TYPE_LABELS[type]}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div>
        <BeredningFacts
          key={`facts-${selected.articleId}`}
          articleId={selected.articleId}
          articleNumber={selected.articleNumber}
          name={selected.name}
          isPhantom={selected.isPhantom}
          isCardArticle={selected.articleId === article.id}
          drawings={drawings}
        />

        {data ? (
          <BeredningView
            key={selected.articleId}
            articleId={selected.articleId}
            articleNumber={selected.articleNumber}
            bom={data.bom}
            routing={data.routing}
            workCenters={workCenters}
            groups={groups}
            onChanged={handleChanged}
            onFilesChanged={() => setFilesVersion((v) => v + 1)}
          />
        ) : (
          <p className={styles.loading}>Laddar…</p>
        )}

        {/* The selected article's drawings (Ritningar i Beredningen). */}
        <div className={styles.sectionGap}>
          <DrawingsPanel key={`drawings-${selected.articleId}-${filesVersion}`} articleId={selected.articleId} onDrawings={setDrawings} />
        </div>
      </div>
    </div>
  );
}
