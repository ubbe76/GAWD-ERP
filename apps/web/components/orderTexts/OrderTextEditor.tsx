"use client";

import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import type { Editor, JSONContent } from "@tiptap/core";
import { AlignCenter, AlignLeft, AlignRight, Bold, Heading2, Italic, List, ListOrdered, Redo2, Strikethrough, Underline, Undo2 } from "lucide-react";
import {
  ORDER_TEXT_ALIGN_LABELS,
  ORDER_TEXT_COLOR_KEYS,
  ORDER_TEXT_COLOR_LABELS,
  ORDER_TEXT_DEFAULT_COLOR,
  ORDER_TEXT_FONTS,
  ORDER_TEXT_FONT_LABELS,
  ORDER_TEXT_SIZE_KEYS,
  ORDER_TEXT_SIZE_LABELS,
  type OrderTextAlign,
  type OrderTextColor,
  type OrderTextDocument,
} from "../../lib/orderTextCatalog";
import { documentToEditorJson, editorJsonToDocument, type EditorNode } from "../../lib/orderTextEditor";
import { orderTextExtensions } from "./orderTextExtensions";
import { ORDER_TEXT_COLOR_VARS } from "./orderTextStyle";
import styles from "./OrderTexts.module.css";

// Ordertexter (0254): the editor of a text — TipTap (ProseMirror) limited to
// what the stored format holds, on the paper (the theme's --paper-* tokens).
// Reports the stored document on every change; the dialog saves it.
interface Props {
  initial: OrderTextDocument | null;
  onChange: (doc: OrderTextDocument) => void;
  // For the dialog's first focus.
  autoFocus?: boolean;
  // Esc inside the editor: ProseMirror takes the key, so the dialog's own
  // close (with its unsaved question) is called from here instead.
  onEscape?: () => void;
}

interface ToolbarState {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  heading: boolean;
  bulletList: boolean;
  orderedList: boolean;
  align: OrderTextAlign;
  color: string;
  font: string;
  size: string;
  canUndo: boolean;
  canRedo: boolean;
}

function readState(editor: Editor): ToolbarState {
  const style = editor.getAttributes("textStyle") as { color?: string | null; font?: string | null; size?: string | null };
  const block = editor.isActive("heading") ? editor.getAttributes("heading") : editor.getAttributes("paragraph");
  return {
    bold: editor.isActive("bold"),
    italic: editor.isActive("italic"),
    underline: editor.isActive("underline"),
    strike: editor.isActive("strike"),
    heading: editor.isActive("heading"),
    bulletList: editor.isActive("bulletList"),
    orderedList: editor.isActive("orderedList"),
    align: (block.align as OrderTextAlign | undefined) ?? "left",
    color: style.color ?? "black",
    font: style.font ?? "sans",
    size: style.size ?? "normal",
    canUndo: editor.can().undo(),
    canRedo: editor.can().redo(),
  };
}

const ALIGN_ICONS = { left: AlignLeft, center: AlignCenter, right: AlignRight } as const;

// One of the style's three keys, the others kept; all three at their
// defaults removes the mark.
function setStyle(editor: Editor, key: "color" | "font" | "size", value: string) {
  const current = editor.getAttributes("textStyle") as Record<string, string | null | undefined>;
  const next = { color: current.color ?? null, font: current.font ?? null, size: current.size ?? null, [key]: value };
  editor.chain().focus().setMark("textStyle", next).run();
}

function Toolbar({ editor }: { editor: Editor }) {
  const state = useEditorState({ editor, selector: ({ editor: e }) => readState(e) });
  const toggle = (label: string, pressed: boolean, onClick: () => void, icon: ReactNode, disabled = false) => (
    <button
      type="button"
      className={styles.toolButton}
      aria-pressed={pressed}
      aria-label={label}
      title={label}
      disabled={disabled}
      // The editor keeps its selection: a mousedown on the button must not move focus.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
    >
      {icon}
    </button>
  );
  const chain = () => editor.chain().focus();
  return (
    <div className={styles.toolbar} role="toolbar" aria-label="Textformatering">
      <span className={styles.toolbarGroup}>
        <select
          className={styles.toolSelect}
          aria-label="Typsnitt"
          value={state.font}
          onChange={(e) => setStyle(editor, "font", e.target.value)}
        >
          {ORDER_TEXT_FONTS.map((font) => (
            <option key={font} value={font}>
              {ORDER_TEXT_FONT_LABELS[font]}
            </option>
          ))}
        </select>
        <select
          className={styles.toolSelect}
          aria-label="Storlek"
          value={state.size}
          onChange={(e) => setStyle(editor, "size", e.target.value)}
        >
          {ORDER_TEXT_SIZE_KEYS.map((size) => (
            <option key={size} value={size}>
              {ORDER_TEXT_SIZE_LABELS[size]}
            </option>
          ))}
        </select>
      </span>
      <span className={styles.toolbarSep} />
      <span className={styles.toolbarGroup}>
        {toggle("Fet", state.bold, () => chain().toggleBold().run(), <Bold size={16} aria-hidden />)}
        {toggle("Kursiv", state.italic, () => chain().toggleItalic().run(), <Italic size={16} aria-hidden />)}
        {toggle("Understruken", state.underline, () => chain().toggleUnderline().run(), <Underline size={16} aria-hidden />)}
        {toggle("Genomstruken", state.strike, () => chain().toggleStrike().run(), <Strikethrough size={16} aria-hidden />)}
      </span>
      <span className={styles.toolbarSep} />
      <span className={styles.toolbarGroup} role="group" aria-label="Textfärg">
        {ORDER_TEXT_COLOR_KEYS.map((key) => (
          <button
            key={key}
            type="button"
            className={styles.swatch}
            style={{ background: ORDER_TEXT_COLOR_VARS[key] }}
            aria-pressed={state.color === key}
            aria-label={`Textfärg ${swatchLabel(key)}`}
            title={swatchLabel(key)}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setStyle(editor, "color", key)}
          />
        ))}
      </span>
      <span className={styles.toolbarSep} />
      <span className={styles.toolbarGroup}>
        {toggle("Rubrik", state.heading, () => chain().toggleHeading({ level: 2 }).run(), <Heading2 size={16} aria-hidden />)}
        {toggle("Punktlista", state.bulletList, () => chain().toggleBulletList().run(), <List size={16} aria-hidden />)}
        {toggle("Numrerad lista", state.orderedList, () => chain().toggleOrderedList().run(), <ListOrdered size={16} aria-hidden />)}
      </span>
      <span className={styles.toolbarSep} />
      <span className={styles.toolbarGroup}>
        {(["left", "center", "right"] as const).map((align) => {
          const Icon = ALIGN_ICONS[align];
          return (
            <Fragment key={align}>
              {toggle(
                ORDER_TEXT_ALIGN_LABELS[align],
                state.align === align,
                () => chain().updateAttributes("paragraph", { align }).updateAttributes("heading", { align }).run(),
                <Icon size={16} aria-hidden />
              )}
            </Fragment>
          );
        })}
      </span>
      <span className={styles.toolbarSep} />
      <span className={styles.toolbarGroup}>
        {toggle("Ångra", false, () => chain().undo().run(), <Undo2 size={16} aria-hidden />, !state.canUndo)}
        {toggle("Gör om", false, () => chain().redo().run(), <Redo2 size={16} aria-hidden />, !state.canRedo)}
      </span>
    </div>
  );
}

// Black is the paper's own text colour, which a dark theme shows light —
// the swatch says so rather than show a white "Svart".
function swatchLabel(key: OrderTextColor): string {
  return key === ORDER_TEXT_DEFAULT_COLOR ? `${ORDER_TEXT_COLOR_LABELS[key]} (vanlig textfärg)` : ORDER_TEXT_COLOR_LABELS[key];
}

export function OrderTextEditor({ initial, onChange, autoFocus = false, onEscape }: Props) {
  const [focused, setFocused] = useState(false);
  // The latest callbacks without re-creating the editor.
  const onChangeRef = useRef(onChange);
  const onEscapeRef = useRef(onEscape);
  useEffect(() => {
    onChangeRef.current = onChange;
    onEscapeRef.current = onEscape;
  }, [onChange, onEscape]);

  const editor = useEditor({
    extensions: orderTextExtensions(),
    content: initial ? (documentToEditorJson(initial) as JSONContent) : "",
    immediatelyRender: false,
    autofocus: autoFocus ? "end" : false,
    editorProps: {
      attributes: { "aria-label": "Text", "aria-multiline": "true", role: "textbox" },
      handleKeyDown: (_view, event) => {
        if (event.key !== "Escape" || !onEscapeRef.current) return false;
        event.preventDefault();
        onEscapeRef.current();
        return true;
      },
    },
    onUpdate: ({ editor: e }) => onChangeRef.current(editorJsonToDocument(e.getJSON() as EditorNode)),
    onFocus: () => setFocused(true),
    onBlur: () => setFocused(false),
  });

  // Report the starting document too, so Spara can tell "unchanged".
  useEffect(() => {
    if (editor) onChangeRef.current(editorJsonToDocument(editor.getJSON() as EditorNode));
  }, [editor]);

  if (!editor) return <div className={`${styles.paper} ${styles.editor}`} aria-busy="true" />;
  return (
    <div>
      <Toolbar editor={editor} />
      <div className={[styles.paper, styles.editor, focused && styles.editorFocus].filter(Boolean).join(" ")} onClick={() => editor.chain().focus().run()}>
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}
