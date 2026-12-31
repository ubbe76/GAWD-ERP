// Text a register keeps in capitals, as people write it: "PROVBY PLÅT OCH
// SVETS AB" → "Provby Plåt och Svets AB". Anything with a small letter in it
// is somebody's own spelling and is left alone.
//
// An abbreviation that can be read as a word is not told from one (a company
// called ABC becomes Abc): the name is a proposal in a form.
const SMALL = new Set(["I", "OCH", "PÅ", "AV", "FÖR", "TILL", "MED", "VID", "FRÅN", "SAMT", "VON", "AF", "C/O", "LGH", "TR", "PUBL"]);
const CAPITALS = new Set(["AB", "IT", "EU", "VA", "EF", "UF", "USA", "II", "III", "IV"]);
const SPELLED: Record<string, string> = { BRF: "Brf" };

function word(text: string, first: boolean): string {
  if (SPELLED[text]) return SPELLED[text];
  // A name can begin with "I"; an address with "c/o".
  if (SMALL.has(text) && !(first && text !== "C/O")) return text.toLocaleLowerCase("sv");
  const isAbbreviation = CAPITALS.has(text) || /\d/.test(text) || !/[AEIOUYÅÄÖÉÜ]/.test(text) || text.length === 1;
  return isAbbreviation ? text : text[0] + text.slice(1).toLocaleLowerCase("sv");
}

export function fromCapitals(text: string): string {
  if (/\p{Ll}/u.test(text)) return text;
  let first = true;
  // c/o is one word; otherwise hyphens, slashes, dots and brackets part them.
  return text.replace(/(?<![\p{L}\d])C\/O(?![\p{L}\d])|[\p{L}\d]+(?:['’:][\p{L}\d]+)*/gu, (found) => {
    const result = word(found, first);
    first = false;
    return result;
  });
}
