// What search engines and shared links read: the head of index.html, one static page per structure ("mẫu câu"), their list
// and sitemap.xml. Written into dist by vite.config.ts at build; the app itself never loads this. Why and how: web/SEO.md.
// Pure functions: text in, text out (site.test.ts).
import { FRAME_BY_ID, FRAMES, PASSAGES } from '../content';
import { mark } from '../core/explain';
import { expand } from '../core/pattern';
import { LEVELS, type Frame, type Passage, type Sentence, type Slip } from '../core/types';
import { FRAME_GROUPS, type FrameGroup, type FramePage } from './framePages';

export const SITE_URL = 'https://dailyenglish.qzz.io/';
export const SITE_NAME = 'Daily English';
/** Folder of the static pages. web/scripts/old-links.txt must never hold it. */
export const PAGES_DIR = 'mau-cau';
const LISTENING = { name: 'Daily Listening', url: 'https://dailyenglish.qzz.io/english-listening/', what: 'luyện nghe tiếng Anh, nối âm, nuốt âm' };
const IMAGE = `${SITE_URL}og-image.png`;
const IMAGE_ALT = 'Mình quên khóa cửa rồi: I forgot to lock the door, không phải I forgot locking.';

export const pageUrl = (slug = ''): string => `${SITE_URL}${PAGES_DIR}/${slug ? `${slug}/` : ''}`;
/** The structure inside the app, from its static page. */
export const appHref = (id: string): string => `../../#/mau/${id}`;

// ── text ──
export const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** "*take* là đem đi" → bold English, as Stars in ui/bits.tsx. */
const stars = (s: string): string => s.split('*').map((t, i) => (i % 2 ? `<b lang="en">${esc(t)}</b>` : esc(t))).join('');
const plain = (s: string): string => s.replace(/\*/g, '');
const jsonLd = (x: unknown): string => JSON.stringify(x).replace(/</g, '\\u003c');
const marked = (en: string, f: Frame): string => mark(en, f.en).map(([t, on]) => (on ? `<mark>${esc(t)}</mark>` : esc(t))).join('');

// ── content ──
/** The groups with their structures: every structure exactly once, or the build stops. */
export function groupsOf(groups: readonly FrameGroup[] = FRAME_GROUPS): (Omit<FrameGroup, 'pages'> & { pages: (FramePage & { frame: Frame })[] })[] {
  const left = new Set(FRAMES.map((f) => f.id));
  const slugs = new Set<string>();
  const out = groups.map((x) => ({
    ...x,
    pages: x.pages.map((p) => {
      const frame = FRAME_BY_ID.get(p.id);
      if (!frame || !left.delete(p.id)) throw new Error(`src/site/framePages.ts: mẫu "${p.id}" không có hoặc ghi hai lần`);
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(p.slug) || slugs.has(p.slug)) throw new Error(`src/site/framePages.ts: địa chỉ "${p.slug}" sai hoặc trùng`);
      slugs.add(p.slug);
      return { ...p, frame };
    }),
  }));
  if (left.size) throw new Error(`src/site/framePages.ts: chưa có trang cho ${[...left].join(', ')}`);
  return out;
}

const met = (f: Frame): { from: Passage; s: Sentence }[] => PASSAGES.flatMap((from) => from.sentences.filter((s) => s.frame === f.id).map((s) => ({ from, s })));

const words = (s: string): string[] => s.toLowerCase().replace(/[’‘]/g, "'").match(/[a-z']+/g) ?? [];
/** Words that say nothing about which structure a mistake is in. */
const COMMON = new Set(['i', 'you', 'he', 'she', 'we', 'they', 'it', 'me', 'him', 'her', 'us', 'them', 'my', 'your', 'a', 'an', 'the', 'to', 'of', 'in', 'on', 'at', 'for', 'and', 'is', 'was', 'are', 'were', 'be', 'do', 'doing', 'done', 'did', 'someone', 'something', 'go', 'that']);
/** Common words that ARE the structure in these. */
const OWN: Record<string, readonly string[]> = { 'going-to': ['going'], comparison: ['bigger', 'big'], 'more-more': ['longer', 'higher', 'harder', 'worse', 'angrier'], 'want-you-to': ['wants'], 'been-doing': ['been'], 'its-been': ['been', 'since'], 'could-you': ['can'], 'it-takes': ['took'], 'spend-doing': ['sitting'], 'while-when': ['cooking', 'working'] };
/** Structures about the past or the unreal. Elsewhere a slip in the tense alone ("have to" for "had to") is right English out of its story. */
const PAST = new Set(['used-to', 'while-when', 'its-been', 'should-have', 'i-wish', 'if-had', 'if-not-for', 'must-have', 'about-time']);

/** Right English that only misses its passage ("it's not too far"): marked there, never shown as a mistake on a page of its own. */
const FINE = new Set(['it is not too far', 'i look forward', 'finally', "didn't sleep", "didn't give me", 'i worked on', 'waited for', 'did you ever go', "didn't come back", 'i take the stairs', 'i will ask', 'turned around and round']);

/** The usual mistakes about the structure itself, from the passages it is met in. */
export function slipsOf(f: Frame, max = 4): { wrong: string; right: string; why: string }[] {
  const key = new Set([...words(f.en).filter((w) => !COMMON.has(w)), ...(OWN[f.id] ?? [])]);
  const out: { wrong: string; right: string; why: string }[] = [];
  for (const { s } of met(f)) {
    // the words of this very sentence that are the structure ("ended up"), its other forms included
    const here = new Set([...key, ...mark(s.model, f.en).filter(([, on]) => on).flatMap(([t]) => words(t)).filter((w) => !COMMON.has(w))]);
    for (const x of s.slips as readonly Slip[]) {
      if (x.topic === 'qua-khu' && !PAST.has(f.id)) continue;
      const hits = words(x.right).some((w) => here.has(w));
      const said = words(x.why.split('*').filter((_, i) => i % 2).join(' ')).some((w) => here.has(w));
      if (!hits || !said) continue;
      const wrong = expand(x.wrong)[0];
      if (FINE.has(wrong.toLowerCase()) || out.some((o) => o.why === x.why || o.wrong === wrong)) continue;
      out.push({ wrong, right: x.right, why: x.why });
    }
  }
  return out.slice(0, max);
}

/** One or two sentences for the search result: how it is used, then a sentence of it. */
export function describe(f: Frame): string {
  const d = f.drills[0];
  const example = `Ví dụ: “${d.vi}” là “${d.model}”`;
  const name = `${f.en.replace(/ …$/, '')}: ${f.vi.replace(/\s*…$/, '')}`;
  const all = `${name[0].toUpperCase()}${name.slice(1)}. ${plain(f.note)} ${example}`;
  if (all.length <= 165) return all;
  // too long for a result: as many sentences of the note as fit, at least one
  const note = plain(f.note).split(/(?<=[.…]) /);
  while (note.length > 1 && [...note, example].join(' ').length > 175) note.pop();
  return [...note, example].join(' ');
}

// ── pages ──
export interface SiteFile {
  path: string;
  content: string;
}

const SAY_ICON = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298zM16 9a5 5 0 0 1 0 6M19.364 18.364a9 9 0 0 0 0-12.728"/></svg>';
const MARK = '<svg class="mark" width="32" height="32" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="16"/><path d="M22 19c2.6-5.2 6.6-5.4 10-2.6s7.4 2.6 10-2.6M20.5 39h23a11.5 11.5 0 1 0-3.6 8.4"/></svg>';
/** The theme chosen in the app (index.html does the same). */
const THEME = `try{var t=JSON.parse(localStorage.getItem('dich-cau:settings')||'{}').theme;if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(e){}`;
/** The browser's English voice, chosen as in core/say.ts. No voice, no buttons. */
const SAY = `(function(){var s=window.speechSynthesis;if(!s)return;s.getVoices();document.querySelectorAll('.hear').forEach(function(b){b.hidden=false;b.onclick=function(){s.cancel();var v=s.getVoices().filter(function(x){return/^en[-_]US/i.test(x.lang)});var u=new SpeechSynthesisUtterance(b.parentNode.querySelector('.en').textContent.replace(/[“”"]/g,''));u.lang='en-US';var c=v.find(function(x){return/natural|google|samantha|ava/i.test(x.name)})||v[0];if(c)u.voice=c;s.speak(u)}})})()`;

function shareTags(type: string, url: string, title: string, description: string): [attr: 'name' | 'property', key: string, value: string][] {
  return [
    ['property', 'og:type', type], ['property', 'og:site_name', SITE_NAME], ['property', 'og:locale', 'vi_VN'], ['property', 'og:url', url],
    ['property', 'og:title', title], ['property', 'og:description', description], ['property', 'og:image', IMAGE],
    ['property', 'og:image:width', '1200'], ['property', 'og:image:height', '630'], ['property', 'og:image:alt', IMAGE_ALT],
    ['name', 'twitter:card', 'summary_large_image'],
  ];
}

function document({ root, url, title, description, ld, main, css, extra }: { root: string; url: string; title: string; description: string; ld: unknown; main: string; css: string; extra: string }): string {
  return `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)} | ${SITE_NAME}</title>
<meta name="description" content="${esc(description)}">
<meta name="robots" content="max-image-preview:large">
<meta name="theme-color" content="#0b0d17" media="(prefers-color-scheme: dark)">
<meta name="theme-color" content="#f6f2ec" media="(prefers-color-scheme: light)">
<link rel="icon" href="${root}favicon.svg">
<link rel="apple-touch-icon" href="${root}apple-touch-icon.png">
<link rel="canonical" href="${url}">
${shareTags('article', url, title, description).map(([a, k, v]) => `<meta ${a}="${k}" content="${esc(v)}">`).join('\n')}
<script>${THEME}</script>
<link rel="stylesheet" href="${root}${css}">
<style>${extra}</style>
<script type="application/ld+json">${jsonLd(ld)}</script>
</head>
<body>
<div class="stage site">
<header class="site-top"><a class="brand" href="${root}">${MARK}${SITE_NAME}</a>${root === '../' ? '' : '<a href="../">Tất cả mẫu câu</a>'}</header>
<main class="page">
${main}
</main>
<footer class="site-end"><p>${SITE_NAME} là app miễn phí để tập dịch câu tiếng Việt đời thường sang tiếng Anh, chạy ngay trên trình duyệt.</p><p>Cùng nhà: <a href="${LISTENING.url}">${LISTENING.name}</a>, ${LISTENING.what}.</p></footer>
</div>
<script>${SAY}</script>
</body>
</html>
`;
}

const breadcrumb = (...items: [name: string, url: string][]) => ({ '@type': 'BreadcrumbList', itemListElement: items.map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })) });
const pair = (vi: string, en: string, f: Frame, under = ''): string => `<li class="pair"><span>${esc(vi)}</span><span class="en" lang="en">${marked(en, f)}</span>${under}<button type="button" class="hear" hidden aria-label="Nghe câu: ${esc(en)}">${SAY_ICON}</button></li>`;

function frameMain(f: Frame, group: ReturnType<typeof groupsOf>[number]): string {
  const slips = slipsOf(f);
  const from = met(f);
  const at = group.pages.findIndex((p) => p.id === f.id);
  // the neighbours in the group, going round
  const near = [1, 2, 3, 4].map((n) => group.pages[(at + n) % group.pages.length]).filter((p, i, all) => p.id !== f.id && all.indexOf(p) === i);
  const examples = `<section><h2>Câu ví dụ</h2><ul class="rows">${f.drills.map((d) => pair(d.vi, d.model, f)).join('')}</ul></section>`;
  const wrongs = slips.length ? `<section><h2>Hay sai chỗ này</h2><ul class="rows wrongs">${slips.map((x) => `<li><p class="swap" lang="en"><del>${esc(x.wrong)}</del><span aria-hidden="true">→</span><ins>${esc(x.right)}</ins></p><p class="why">${stars(x.why)}</p></li>`).join('')}</ul></section>` : '';
  const passages = from.length ? `<section><h2>Trong bài dịch</h2><ul class="rows">${from.slice(0, 4).map(({ from: x, s }) => pair(s.vi, s.model, f, `<small>Bài <a href="../../#/bai/${x.id}">${esc(x.title)}</a></small>`)).join('')}</ul></section>` : '';
  const others = `<section${passages && wrongs ? '' : ' class="group"'}><h2>${esc(group.name)}: mẫu khác</h2><ul class="rows">${near.map((p) => `<li><a href="../${p.slug}/"><b lang="en">${esc(p.frame.en)}</b><small>${esc(p.frame.vi)}</small></a></li>`).join('')}</ul></section>`;
  const row = (...parts: string[]) => `<div class="cols">${parts.join('')}</div>`;
  return `<p class="path"><a href="../#${group.id}">${esc(group.name)}</a></p>
<h1 class="say" lang="en">${esc(f.en)}</h1>
<p class="read">${esc(f.vi)}</p>
<p class="lead">${stars(f.note)}</p>
<div class="job-go"><a class="go" href="${appHref(f.id)}">Tập mẫu này trong app</a><span class="muted">${f.drills.length} câu ngắn, dịch xong xem câu mẫu ngay. Không cần tài khoản.</span></div>
${row(examples, wrongs || passages)}
${wrongs && passages ? row(passages, others) : others}`;
}

export const listTitle = (): string => `${FRAMES.length} mẫu câu tiếng Anh giao tiếp hay dùng, có ví dụ`;
const LIST_DESCRIPTION = 'Mẫu câu tiếng Anh dùng hằng ngày, xếp theo điều bạn muốn nói: kể chuyện, nhờ vả, tiếc, đoán, so sánh. Mỗi mẫu có câu ví dụ đời thường và chỗ người Việt hay sai.';

export function sitemap(urls: readonly string[]): string {
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `<url><loc>${esc(u)}</loc></url>`).join('\n')}\n</urlset>\n`;
}

/** Every file to add to the build. `css`: the app's stylesheet in dist; `pageCss`: site/page.css. */
export function buildSite({ css, pageCss }: { css: string; pageCss: string }): SiteFile[] {
  const extra = pageCss.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s*\n\s*/g, '').trim();
  const groups = groupsOf();
  const files: SiteFile[] = [];
  for (const group of groups) {
    for (const p of group.pages) {
      const url = pageUrl(p.slug);
      const description = describe(p.frame);
      const ld = { '@context': 'https://schema.org', '@graph': [
        { '@type': 'LearningResource', name: p.title, description, url, image: IMAGE, inLanguage: 'vi', learningResourceType: 'Mẫu câu', teaches: p.frame.en, educationalLevel: LEVELS[p.frame.level], isAccessibleForFree: true, isPartOf: { '@id': `${SITE_URL}#website` } },
        breadcrumb([SITE_NAME, SITE_URL], ['Mẫu câu tiếng Anh', pageUrl()], [p.title, url]),
      ] };
      files.push({ path: `${PAGES_DIR}/${p.slug}/index.html`, content: document({ root: '../../', url, title: p.title, description, ld, main: frameMain(p.frame, group), css, extra }) });
    }
  }
  const list = `<h1>Mẫu câu tiếng Anh hay dùng</h1>
<p class="lead">${FRAMES.length} mẫu người Mỹ dùng hằng ngày, xếp theo điều bạn muốn nói. Mỗi mẫu có câu ví dụ, nút nghe, và chỗ người Việt hay sai.</p>
<div class="job-go"><a class="go" href="../">Mở app</a><span class="muted">Miễn phí, không cần tài khoản.</span></div>
<nav class="jump" aria-label="Nhóm mẫu câu">${groups.map((x) => `<a href="#${x.id}">${esc(x.name)}</a>`).join('')}</nav>
${groups.map((x) => `<section class="group" id="${x.id}"><h2>${esc(x.name)}</h2><ul class="rows">${x.pages.map((p) => `<li><a href="${p.slug}/"><b lang="en">${esc(p.frame.en)}</b><small>${esc(p.frame.vi)}</small></a></li>`).join('')}</ul></section>`).join('\n')}`;
  const ld = { '@context': 'https://schema.org', '@graph': [
    { '@type': 'CollectionPage', name: listTitle(), description: LIST_DESCRIPTION, url: pageUrl(), image: IMAGE, inLanguage: 'vi', isPartOf: { '@id': `${SITE_URL}#website` } },
    breadcrumb([SITE_NAME, SITE_URL], ['Mẫu câu tiếng Anh', pageUrl()]),
  ] };
  files.push({ path: `${PAGES_DIR}/index.html`, content: document({ root: '../', url: pageUrl(), title: listTitle(), description: LIST_DESCRIPTION, ld, main: list, css, extra }) });
  files.push({ path: 'sitemap.xml', content: sitemap([SITE_URL, pageUrl(), ...groups.flatMap((x) => x.pages.map((p) => pageUrl(p.slug)))]) });
  return files;
}

/** What index.html gets at build: who this is, for search engines, and words to read where no script runs. */
export function homeExtras(title: string, description: string): { ld: string; noscript: string } {
  const ld = { '@context': 'https://schema.org', '@graph': [
    { '@type': 'WebSite', '@id': `${SITE_URL}#website`, name: SITE_NAME, url: SITE_URL, inLanguage: 'vi', description },
    { '@type': 'WebApplication', name: SITE_NAME, url: SITE_URL, image: IMAGE, inLanguage: 'vi', description, applicationCategory: 'EducationalApplication', operatingSystem: 'Any', browserRequirements: 'Cần bật JavaScript', isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: 'VND' } },
  ] };
  const noscript = `<main class="page"><h1>${esc(title)}</h1><p class="lead">${esc(description)}</p>
<p class="lead">Có ${PASSAGES.length} bài theo bốn cấp, từ dễ tới rất khó: đi trễ, ghé siêu thị, phỏng vấn, cãi nhau, mắc mưa. App chạy trong trình duyệt, miễn phí, cần bật JavaScript.</p>
<h2><a href="${PAGES_DIR}/">${esc(listTitle())}</a></h2><ul class="rows">${groupsOf().map((x) => `<li><a href="${PAGES_DIR}/#${x.id}"><b>${esc(x.name)}</b></a></li>`).join('')}</ul>
<p class="lead">Cùng nhà: <a href="${LISTENING.url}">${LISTENING.name}</a>, ${LISTENING.what}.</p></main>`;
  return { ld: jsonLd(ld), noscript };
}
