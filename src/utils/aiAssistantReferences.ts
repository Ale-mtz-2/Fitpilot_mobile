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

export type AiAssistantCitationPiece = { kind: 'text'; text: string } | { kind: 'cite'; n: number };

// "[1]", "[2]" or "[1, 2]" at the end of a sentence; the space before it is
// part of the marker, so the chip sits right after the word.
const MARKER = /\s?\[(\d{1,2}(?:\s*[,;]\s*\d{1,2})*)\]/g;

/** The answer's text cut into plain text and the citation numbers in it. */
export const splitAiAssistantCitations = (text: string): AiAssistantCitationPiece[] => {
  const pieces: AiAssistantCitationPiece[] = [];
  let last = 0;
  for (const match of text.matchAll(MARKER)) {
    const start = match.index ?? 0;
    if (start > last) pieces.push({ kind: 'text', text: text.slice(last, start) });
    for (const n of match[1].split(/[,;]/)) {
      pieces.push({ kind: 'cite', n: Number(n.trim()) });
    }
    last = start + match[0].length;
  }
  if (last < text.length) pieces.push({ kind: 'text', text: text.slice(last) });
  return pieces;
};

type SourceLike = {
  n: number;
  verified: boolean;
  authors: string | null;
  journal: string | null;
  year: number | null;
};

/** "Kreider 2017": the source as its citation chip names it. */
export const aiAssistantSourceLabel = (source: SourceLike): string => {
  const family = source.verified ? source.authors?.split(/[\s,]/)[0] : undefined;
  const name = family || (source.verified ? source.journal : null);
  if (!name) return `Fuente ${source.n}`;
  const short = name.length > 24 ? `${name.slice(0, 23)}…` : name;
  return source.year ? `${short} ${source.year}` : short;
};

/** "Kreider RB et al." from "Kreider RB, Kalman DS, Antonio J, et al." */
export const aiAssistantSourceAuthors = (authors: string | null): string | null => {
  if (!authors) return null;
  const [first, ...rest] = authors.split(',').map((name) => name.trim());
  return rest.length ? `${first} et al.` : first;
};

/** "doi.org" or "pubmed.ncbi.nlm.nih.gov": where the link opens. */
export const aiAssistantSourceHost = (url: string | null): string | null =>
  url ? (/^https?:\/\/([^/]+)/i.exec(url)?.[1] ?? null) : null;

export type AiAssistantCitationGroupPiece =
  | { kind: 'text'; text: string }
  | { kind: 'cites'; ns: number[] };

/**
 * Citations side by side ("[1, 2]" or "[1][2]") as one group, so the text
 * shows one tag for them, "Kreider 2017 +1", as a browser would.
 */
export const groupAiAssistantCitations = (
  pieces: readonly AiAssistantCitationPiece[],
): AiAssistantCitationGroupPiece[] => {
  const groups: AiAssistantCitationGroupPiece[] = [];
  for (const piece of pieces) {
    if (piece.kind === 'text') {
      groups.push(piece);
      continue;
    }
    const last = groups[groups.length - 1];
    if (last?.kind === 'cites') {
      if (!last.ns.includes(piece.n)) last.ns.push(piece.n);
    } else {
      groups.push({ kind: 'cites', ns: [piece.n] });
    }
  }
  return groups;
};

type SiteLike = {
  url: string | null;
  site?: string | null;
  site_name?: string | null;
};

/**
 * "BioMed Central": the site a source opens, by its short name; the host of
 * its link for a message sent before sites were known.
 */
export const aiAssistantSourceSiteName = (source: SiteLike): string | null =>
  source.site_name || source.site || aiAssistantSourceHost(source.url);

// While the answer is typed out, its end can hold a citation that is only
// half written ("[", "[1", "[1, ") or the first letters of "Referencias:".
const PARTIAL_MARKER = /\s?\[(?:\d{1,2}(?:\s*[,;]\s*\d{0,2})*)?$/;
const HEADING_WORD = 'referencias:';

/**
 * The text being typed, without a citation or a "Referencias:" heading that
 * is still being written at its end: those show as a tag and as the sources,
 * never as letters appearing one by one.
 */
export const trimAiAssistantStreamingTail = (text: string): string => {
  const trimmed = text.replace(PARTIAL_MARKER, '');
  const lastBreak = trimmed.lastIndexOf('\n');
  const lastLine = trimmed
    .slice(lastBreak + 1)
    .trim()
    .toLowerCase();
  if (lastLine && HEADING_WORD.startsWith(lastLine)) {
    return trimmed.slice(0, lastBreak + 1).replace(/\s+$/, '');
  }
  return trimmed;
};

// A "- " line of the list whose text has not arrived yet.
const PARTIAL_ITEM = /^\s*[-•*]\s*$/;

/**
 * The note under the references while it is typed out, or null while it is
 * only the dash of the next reference.
 */
export const aiAssistantStreamingNote = (note: string | null): string | null =>
  note && !PARTIAL_ITEM.test(note) ? note : null;
