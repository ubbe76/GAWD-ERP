import {
  ArrowLeftRight,
  BadgeCheck,
  Ban,
  Banknote,
  BellRing,
  Calculator,
  CalendarClock,
  Check,
  CircleX,
  Download,
  Factory,
  FileCheck2,
  FileMinus,
  FileOutput,
  FilePlus2,
  Files,
  ListChecks,
  ListTree,
  Lock,
  MailCheck,
  MoveRight,
  PackageCheck,
  PackageOpen,
  Play,
  Plus,
  Printer,
  ReceiptText,
  RotateCcw,
  Send,
  Stamp,
  ThumbsDown,
  Truck,
  UserPlus,
  type LucideIcon,
} from "lucide-react";

// Programramen (the user's sketch): the document toolbar's buttons carry an
// icon — Skriv ut, Orderbekräftelse, Utleverera, Fakturera … The cards keep
// their plain labelled buttons; DocumentActionBar looks the label up here.
const EXACT: Record<string, LucideIcon> = {
  "Lägg till rad": Plus,
  "Kontrollera fraktpris": Calculator,
  Leveranstidskontroll: CalendarClock,
  "Skapa kundorder": FilePlus2,
  Bekräfta: Check,
  "Starta tillverkning": Factory,
  Leverera: Truck,
  Utleveransrutinen: ListChecks,
  Fakturera: ReceiptText,
  Samlingsfakturera: Files,
  "Förlorad…": ThumbsDown,
  "Öppna igen": RotateCcw,
  Frisläpp: Play,
  Efterkalkylera: Calculator,
  "Flytta halvfabrikaten…": MoveRight,
  "Order på det som saknas…": FilePlus2,
  "Strukturorder…": ListTree,
  "Ladda ner PDF": Download,
  "Skicka förfrågan": Send,
  "Markera besvarad": MailCheck,
  "Gör till inköpsorder": FileOutput,
  Utfärda: Stamp,
  "Registrera betalning": Banknote,
  "Skicka påminnelse": BellRing,
  "Skapa kreditfaktura": FileMinus,
  Avsändning: PackageOpen,
  "Bekräfta rader…": ListChecks,
  "Läs in ordererkännande…": FileCheck2,
  "Ta emot leverans": PackageCheck,
  Inleveransrutinen: ListChecks,
  "Stäng order": Lock,
  "Makulera order": Ban,
  // Prisjustering.
  "Genomför nu": Check,
  Ångra: RotateCcw,
  "Ny med samma urval": FilePlus2,
  // Mätinstrument.
  "Registrera kalibrering": BadgeCheck,
  Tilldela: UserPlus,
  Återlämna: RotateCcw,
};

// A label not listed: by its first word.
const PREFIX: [string, LucideIcon][] = [
  ["Skriv ut", Printer],
  ["Avbryt", CircleX],
  ["Byt ", ArrowLeftRight],
  ["Skicka", Send],
  ["Skapa", FilePlus2],
  ["Bekräfta", Check],
];

export function actionIcon(label: string): LucideIcon | null {
  const text = label.replace(/\s+/g, " ").trim();
  return EXACT[text] ?? PREFIX.find(([p]) => text.startsWith(p))?.[1] ?? null;
}
