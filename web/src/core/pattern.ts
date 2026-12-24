// Right answers written short: "{Luckily|Thankfully}, {my boss|he} wasn't {mad|angry}." stands for eight sentences, "{just|} left" for two.

const tidy = (s: string): string => s.replace(/\s+/g, ' ').replace(/ ([,.?!])/g, '$1').trim();

/** Every sentence a pattern stands for. One pass over the text: the answers of a sentence are made while the learner waits. */
export function expand(pattern: string): string[] {
  let i = 0;
  // alternatives up to the closing brace, or up to the end (where "|" is only a character)
  const read = (inside: boolean): string[] => {
    const out = new Set<string>();
    let now = [''];
    const join = (next: string[]) => (now = next.length === 1 ? now.map((a) => a + next[0]) : now.flatMap((a) => next.map((b) => a + b)));
    while (i < pattern.length) {
      const c = pattern[i++];
      if (c === '{') join(read(true));
      else if (c === '}' && inside) break;
      else if (c === '|' && inside) {
        now.forEach((x) => out.add(x));
        now = [''];
      } else {
        let end = i;
        while (end < pattern.length && !'{|}'.includes(pattern[end])) end++;
        join([c + pattern.slice(i, end)]);
        i = end;
      }
    }
    now.forEach((x) => out.add(x));
    return [...out];
  };
  return [...new Set(read(false).map(tidy))];
}
