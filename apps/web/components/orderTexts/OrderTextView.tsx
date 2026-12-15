import type { HTMLAttributes, ReactNode } from "react";
import type { OrderTextBlock, OrderTextDocument, OrderTextInline, OrderTextList } from "../../lib/orderTextCatalog";
import { markDataAttributes, markStyle } from "./orderTextStyle";
import styles from "./OrderTexts.module.css";

// Ordertexter (0254): a stored document as React elements — never HTML
// strings. The paper (white, dark text in every theme: it is the printed
// document) is the caller's wrapper, or <OrderTextPaper>.
function Inline({ nodes, heading }: { nodes: readonly OrderTextInline[]; heading: boolean }) {
  if (nodes.length === 0) return <br />;
  return (
    <>
      {nodes.map((node, index) =>
        node.type === "hardBreak" ? (
          <br key={index} />
        ) : (
          <span key={index} style={markStyle(node.marks, heading)} {...markDataAttributes(node.marks, heading)}>
            {node.text}
          </span>
        )
      )}
    </>
  );
}

function List({ list }: { list: OrderTextList }): ReactNode {
  const items = list.content.map((item, index) => (
    <li key={index}>
      {item.content.map((child, childIndex) =>
        child.type === "paragraph" ? (
          <p key={childIndex} style={{ textAlign: child.attrs.align }}>
            <Inline nodes={child.content} heading={false} />
          </p>
        ) : (
          <List key={childIndex} list={child} />
        )
      )}
    </li>
  ));
  return list.type === "bulletList" ? <ul>{items}</ul> : <ol start={list.attrs.start}>{items}</ol>;
}

function Block({ block }: { block: OrderTextBlock }) {
  if (block.type === "paragraph") {
    return (
      <p style={{ textAlign: block.attrs.align }}>
        <Inline nodes={block.content} heading={false} />
      </p>
    );
  }
  if (block.type === "heading") {
    return (
      <h3 style={{ textAlign: block.attrs.align }}>
        <Inline nodes={block.content} heading />
      </h3>
    );
  }
  return <List list={block} />;
}

export function OrderTextBody({ content }: { content: OrderTextDocument }) {
  return (
    <div className={styles.body}>
      {content.content.map((block, index) => (
        <Block key={index} block={block} />
      ))}
    </div>
  );
}

export function OrderTextPaper({ content, ...rest }: { content: OrderTextDocument } & Omit<HTMLAttributes<HTMLDivElement>, "content">) {
  const { className, ...others } = rest;
  return (
    <div className={[styles.paper, className].filter(Boolean).join(" ")} {...others}>
      <OrderTextBody content={content} />
    </div>
  );
}
