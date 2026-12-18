/**
 * The copilot ends general answers with a "Referencias:" line, one or two
 * "- " lines and a reminder to check with the professional. The bubble shows
 * that part as a footnote, with each DOI tappable.
 */

export type AiAssistantReferences = {
  /** The answer before the references. */
  body: string;
  /** Text on the "Referencias:" line itself, e.g. "no tengo una fuente…". */
  heading: string | null;
  /** One entry per "- " line. */
  items: string[];
  /** What follows the list, usually the reminder to see a professional. */
  note: string | null;
};

const HEADING = /^\s*referencias\s*:\s*(.*)$/i;
const ITEM = /^\s*[-•*]\s+(.+)$/;

/**
 * Splits off the references block, or returns null when the text has none.
 * Works on a partial answer too, while it is still being typed.
 */
export const splitAiAssistantReferences = (text: string): AiAssistantReferences | null => {
  const lines = text.split('\n');
  const start = lines.findIndex((line) => HEADING.test(line));
  if (start < 0) return null;
  const heading = HEADING.exec(lines[start])?.[1]?.trim() || null;
  const items: string[] = [];
  let index = start + 1;
  while (index < lines.length) {
    const line = lines[index];
    const item = ITEM.exec(line);
    if (item) {
      items.push(item[1].trim());
    } else if (line.trim()) {
      break;
    }
    index += 1;
  }
  const note = lines.slice(index).join('\n').trim() || null;
  return {
    body: lines.slice(0, start).join('\n').replace(/\s+$/, ''),
    heading,
    items,
    note,
  };
};

export type AiAssistantReferencePiece =
  | { kind: 'text'; text: string }
  | { kind: 'doi'; text: string; url: string };

// A DOI: "10.", a registrant code, "/" and a suffix up to a space; trailing
// punctuation of the sentence is left out.
const DOI = /(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)?(10\.\d{4,9}\/[^\s"<>]+)/gi;
const TRAILING = /[.,;:)\]]+$/;

/** A reference line cut into plain text and DOIs that open doi.org. */
export const splitAiAssistantDois = (text: string): AiAssistantReferencePiece[] => {
  const pieces: AiAssistantReferencePiece[] = [];
  let last = 0;
  for (const match of text.matchAll(DOI)) {
    const raw = match[1];
    const doi = raw.replace(TRAILING, '');
    const start = match.index ?? 0;
    const end = start + match[0].length - (raw.length - doi.length);
    if (start > last) pieces.push({ kind: 'text', text: text.slice(last, start) });
    pieces.push({
      kind: 'doi',
      text: text.slice(start, end),
      url: `https://doi.org/${doi.split('/').map(encodeURIComponent).join('/')}`,
    });
    last = end;
  }
  if (last < text.length) pieces.push({ kind: 'text', text: text.slice(last) });
  return pieces;
};
