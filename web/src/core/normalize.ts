// Two ways of writing the same words are the same answer: contractions, numbers, British spelling, punctuation, capitals.

const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const numberWords = (n: number): string[] => (n < 20 ? [ONES[n]] : n < 100 ? [TENS[Math.floor(n / 10)], ...(n % 10 ? [ONES[n % 10]] : [])] : [String(n)]);

const WHOLE: Record<string, string> = {
  "can't": 'can not', cannot: 'can not', "won't": 'will not', "shan't": 'shall not', "let's": 'let us', gonna: 'going to', wanna: 'want to', gotta: 'got to',
  "y'all": 'you all', ok: 'okay', yeah: 'yes', mum: 'mom', mummy: 'mommy', 'alright': 'all right', tv: 'television', wifi: 'wi fi', cellphone: 'phone', til: 'until', till: 'until',
  favourite: 'favorite', colour: 'color', neighbour: 'neighbor', neighbours: 'neighbors', neighbourhood: 'neighborhood', apologise: 'apologize', apologised: 'apologized', realise: 'realize', realised: 'realized',
  cancelled: 'canceled', travelling: 'traveling', travelled: 'traveled', centre: 'center', theatre: 'theater', grey: 'gray', learnt: 'learned', dreamt: 'dreamed', burnt: 'burned', programme: 'program', practise: 'practice', cosy: 'cozy',
};
/** 's after these is "is" (or "has"), never an owner. */
const SUBJECTS = new Set(['i', 'he', 'she', 'it', 'that', 'this', 'there', 'here', 'what', 'who', 'where', 'how', 'when', 'everything', 'everyone', 'everybody', 'nobody', 'nothing', 'something', 'someone', 'one']);
/** Typed without the apostrophe: a slip of the finger, not of English. */
const BARE = new Set(['dont', 'doesnt', 'didnt', 'isnt', 'arent', 'wasnt', 'werent', 'havent', 'hasnt', 'hadnt', 'couldnt', 'wouldnt', 'shouldnt', 'mustnt']);
const BARE_WHOLE: Record<string, string> = { cant: "can't", wont: "won't", im: "i'm", ive: "i've", youre: "you're", theyre: "they're", thats: "that's", youve: "you've", weve: "we've", theyve: "they've", lets: "let's", youll: "you'll", theyll: "they'll" };

export interface Word {
  w: string;
  /** Place of the word it was typed as. */
  at: number;
}

export const splitWords = (text: string): string[] => text.trim().split(/\s+/).filter(Boolean);

/** One typed token: its words one after another, each with the ways it can be read. */
function readToken(raw: string, next: string, own: boolean): string[][][] {
  const out: string[][][] = [];
  const typed = raw.toLowerCase().replace(/[’‘`´]/g, "'").normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
  const time = /^\W*(\d{1,2})(?:[:.h](\d{2}))?([ap])\.?m\W*$/.exec(typed) ?? /^\W*(\d{1,2})[:h](\d{2})()\W*$/.exec(typed);
  if (time) {
    const min = Number(time[2] ?? 0);
    return [[[...numberWords(Number(time[1])), ...(min ? [...(min < 10 ? ['oh'] : []), ...numberWords(min)] : []), ...(time[3] ? [`${time[3]}m`] : [])]]];
  }
  for (const part of typed.replace(/\b([ap])\.m\.?/g, '$1m').split(/[^a-z0-9']+/)) {
    let t = part.replace(/^'+|'+$/g, '');
    if (!t) continue;
    if (BARE.has(t)) t = `${t.slice(0, -1)}'t`;
    else if (Object.hasOwn(BARE_WHOLE, t)) t = BARE_WHOLE[t];
    if (/^\d+$/.test(t)) out.push([numberWords(Number(t))]);
    else if (Object.hasOwn(WHOLE, t)) out.push([WHOLE[t].split(' ')]);
    else if (/n't$/.test(t)) out.push([[t.slice(0, -3), 'not']]);
    else if (/'(m|re|ve|ll)$/.test(t)) {
      const [who, b] = t.split("'");
      out.push([[who, { m: 'am', re: 'are', ve: 'have', ll: 'will' }[b]!]]);
    } else if (/'d$/.test(t)) {
      const who = t.slice(0, -2);
      out.push(own ? [[who, /^(better|been)$/.test(next) ? 'had' : 'would']] : [[who, 'would'], [who, 'had']]);
    } else if (/'s$/.test(t)) {
      const who = t.slice(0, -2);
      const subject = SUBJECTS.has(who);
      out.push(own ? [subject ? [who, /^(been|got|had)$/.test(next) ? 'has' : 'is'] : [t]] : [[who, 'is'], ...(/^(a|an|the|no|to|\d.*|)$/.test(next) ? [] : [[who, 'has']]), ...(subject ? [] : [[t]])]);
    } else out.push([[t]]);
  }
  return out;
}
/** The answers of a sentence are the same few words thousands of times over. */
const known = new Map<string, string[][][]>();
function tokenWays(raw: string, next: string, own: boolean): string[][][] {
  const key = `${raw} ${raw.includes("'") || raw.includes('’') ? next : ''} ${own}`;
  let ways = known.get(key);
  if (!ways) {
    if (known.size > 5000) known.clear();
    known.set(key, (ways = readToken(raw, next, own)));
  }
  return ways;
}

/**
 * The words of a text, one list per way of reading it: a learner's "he's" is "he is" or "he has". `own`: an answer of
 * the content, read one way only ("has" before been / got / had, "is" elsewhere; 'd is "had" only before better / been).
 */
export function readings(text: string, own = false): Word[][] {
  let lists: Word[][] = [[]];
  const tokens = splitWords(text);
  tokens.forEach((raw, at) => {
    const next = (tokens[at + 1] ?? '').toLowerCase().replace(/[^a-z]/g, '');
    for (const ways of tokenWays(raw, next, own)) {
      if (ways.length === 1) for (const l of lists) for (const w of ways[0]) l.push({ w, at });
      else lists = lists.flatMap((l) => ways.map((way) => [...l, ...way.map((w) => ({ w, at }))]));
    }
    if (lists.length > 32) lists = lists.slice(0, 32);
  });
  return lists;
}

export const keyOf = (words: readonly Word[]): string => words.map((x) => x.w).join(' ');
/** Every key a text can be read as. */
export const keysOf = (text: string, own = false): string[] => [...new Set(readings(text, own).map(keyOf))];
