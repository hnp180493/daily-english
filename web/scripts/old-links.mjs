// The site before this app had a page at each address of old-links.txt (its sitemap and routes). Each one becomes a small
// page that leads home: links people kept and search engines still open the site instead of an error. Any other old address
// is caught by public/404.html. "today" → dist/today.html: GitHub Pages serves that file at /today.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const dist = resolve(here, '../dist');
const paths = readFileSync(resolve(here, 'old-links.txt'), 'utf8').split(/\r?\n/).filter(Boolean);
const page = `<!doctype html>
<html lang="vi"><head><meta charset="utf-8"><title>Daily English</title><link rel="canonical" href="https://dailyenglish.qzz.io/"><meta http-equiv="refresh" content="0;url=/"></head><body><a href="/">Daily English</a></body></html>
`;
for (const p of paths) {
  // another repository serves /english-listening/ on this address
  if (!/^[\w%-]+(\/[\w%.-]+)*$/.test(p) || p.startsWith('english-listening')) throw new Error(`old-links.txt: "${p}"`);
  const file = resolve(dist, `${p}.html`);
  if (existsSync(file)) throw new Error(`old-links.txt: "${p}" is a file of the app`);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, page);
}
console.log(`${paths.length} old addresses lead home`);
