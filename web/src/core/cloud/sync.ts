// One round with the account: read its document, merge it with this browser's, keep the result in both places.
// The row is written only if nobody wrote it since it was read (rev); otherwise the round starts over.
import { cleanDoc, docText, emptyDoc, mergeDocs, type Doc } from '../merge';
import { isObject } from '../store';

export interface Row {
  rev: number;
  value: string;
}
/** The account's one row. `write` gives the new rev, or null when another machine was faster. */
export interface Remote {
  rev(): Promise<number | null>;
  read(): Promise<Row | null>;
  write(value: string, base: number | null): Promise<number | null>;
}
/** What this browser remembers between rounds. */
export interface Memory {
  /** The account whose learning this browser holds; '' = nobody has signed in here yet. */
  owner: string;
  /** Text of the document as the account last had it, shortened (textId). */
  synced: string;
}
export interface Place {
  local(): Doc;
  apply(d: Doc): void;
  memory(): Memory;
  remember(m: Memory): void;
  /** What an earlier account had not sent yet when another one signed in on this browser. */
  aside(user: string): Doc | null;
  putAside(user: string, d: Doc | null): void;
}

export class NewerApp extends Error {}

export function textId(s: string): string {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return `${s.length}.${(h >>> 0).toString(36)}`;
}

function parse(value: string): Doc {
  const raw: unknown = JSON.parse(value);
  // never write over something this version cannot read
  if (!isObject(raw) || raw.v !== 1) throw new NewerApp();
  return cleanDoc(raw);
}

/** `seen`: the row as the last round left it, to skip reading it whole when it has not changed. Returns that for next time. */
export async function round(user: string, remote: Remote, place: Place, seen: Row | null, still: () => boolean): Promise<Row | null> {
  for (let tries = 0; tries < 4; tries++) {
    const row = seen && (await remote.rev()) === seen.rev ? seen : await remote.read();
    const theirs = row ? parse(row.value) : null;
    if (!still()) return null; // signed out meanwhile
    let mine = place.local();
    const { owner, synced } = place.memory();
    if (owner !== user) {
      // another learner's work never goes into this account
      if (owner) {
        if (textId(docText(mine)) !== synced) place.putAside(owner, mine);
        mine = emptyDoc();
      }
      const left = place.aside(user);
      if (left) mine = mergeDocs(mine, left);
    }
    const both = theirs ? mergeDocs(mine, theirs) : mine;
    const value = docText(both);
    if (value !== docText(place.local())) place.apply(both);
    if (owner !== user) {
      place.putAside(user, null);
      place.remember({ owner: user, synced: '' });
    }
    if (row && value === row.value) {
      place.remember({ owner: user, synced: textId(value) });
      return row;
    }
    if (!row && value === docText(emptyDoc())) return null; // nothing learned yet: no row for it
    const rev = await remote.write(value, row?.rev ?? null);
    if (rev !== null) {
      if (still()) place.remember({ owner: user, synced: textId(value) });
      return { rev, value };
    }
    seen = null;
  }
  throw new Error('busy');
}
