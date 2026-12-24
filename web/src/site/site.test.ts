import { describe as suite, expect, it } from 'vitest';
import oldLinks from '../../scripts/old-links.txt?raw';
import robots from '../../public/robots.txt?raw';
import { FRAMES, PASSAGES } from '../content';
import appCss from '../index.css?raw';
import { FRAME_GROUPS } from './framePages';
import { appHref, buildSite, describe, groupsOf, homeExtras, listTitle, pageUrl, PAGES_DIR, SITE_URL, slipsOf } from './index';
import pageCss from './page.css?raw';

const files = buildSite({ css: 'assets/index-x.css', pageCss });
const pages = files.filter((f) => f.path.endsWith('.html'));
const at = (f: { path: string }) => SITE_URL + f.path.replace(/index\.html$/, '');
const body = (html: string) => html.slice(html.indexOf('<body>'), html.lastIndexOf('<script>'));
const text = (html: string) => body(html).replace(/<[^>]+>/g, ' ');
const one = (html: string, re: RegExp) => re.exec(html)?.[1] ?? '';

suite('the static pages', () => {
  it('are one per structure and their list', () => {
    expect(pages.length).toBe(FRAMES.length + 1);
    expect(new Set(files.map((f) => f.path)).size).toBe(files.length);
  });

  it('stop the build when a structure has no page, or two', () => {
    expect(() => groupsOf(FRAME_GROUPS.slice(1))).toThrow(/chưa có trang/);
    expect(() => groupsOf([...FRAME_GROUPS, FRAME_GROUPS[0]])).toThrow(/hai lần/);
  });

  it('have a title, a description and an address of their own', () => {
    const titles = pages.map((f) => one(f.content, /<title>(.*?)<\/title>/));
    const lines = pages.map((f) => one(f.content, /name="description" content="(.*?)"/));
    expect(new Set(titles).size).toBe(pages.length);
    expect(new Set(lines).size).toBe(pages.length);
    for (const f of FRAMES) expect(describe(f).length, f.id).toBeLessThanOrEqual(190);
    for (const t of titles) expect(t.length, t).toBeLessThanOrEqual(75);
    for (const f of pages) {
      expect(one(f.content, /rel="canonical" href="(.*?)"/)).toBe(at(f));
      expect(f.content.match(/<h1/g)).toHaveLength(1);
    }
  });

  it('show every short sentence, and nothing of how the content is written down', () => {
    for (const g of groupsOf()) {
      for (const p of g.pages) {
        const html = files.find((f) => f.path === `${PAGES_DIR}/${p.slug}/index.html`)!.content;
        const words = body(html).replace(/<\/?mark>/g, '');
        for (const d of p.frame.drills) expect(words).toContain(`>${d.vi.replace(/"/g, '&quot;')}<`);
        expect(text(html), p.id).not.toMatch(/[{}|*]|undefined|null/);
      }
    }
  });

  it('link only to what exists', () => {
    const known = new Set([SITE_URL, ...pages.map(at)]);
    const ids = new Set([...files.find((f) => f.path === `${PAGES_DIR}/index.html`)!.content.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]));
    for (const f of pages) {
      for (const [, href] of body(f.content).matchAll(/<a [^>]*href="([^"]+)"/g)) {
        const u = new URL(href, at(f));
        if (u.pathname.startsWith('/english-listening/')) continue;
        expect(known, `${f.path} → ${href}`).toContain(u.origin + u.pathname);
        const [, kind, id] = /^#\/(mau|bai)\/(.+)$/.exec(u.hash) ?? [];
        if (kind) expect((kind === 'mau' ? FRAMES : PASSAGES).some((x) => x.id === id), href).toBe(true);
        else if (u.hash) expect(ids).toContain(u.hash.slice(1));
      }
    }
    expect(new URL(appHref('used-to'), pageUrl('used-to')).href).toBe(`${SITE_URL}#/mau/used-to`);
  });

  it('use only classes that still have a style', () => {
    const css = appCss + pageCss;
    const used = new Set(pages.flatMap((f) => [...body(f.content).matchAll(/ class="([^"]+)"/g)].flatMap((m) => m[1].split(' '))));
    for (const c of used) expect(css, c).toMatch(new RegExp(`\\.${c}(?![\\w-])`));
  });

  it('carry valid JSON-LD without invented ratings', () => {
    for (const f of pages) {
      const ld = JSON.parse(one(f.content, /ld\+json">(.*?)<\/script>/));
      expect(ld['@graph'].at(-1)['@type']).toBe('BreadcrumbList');
      expect(JSON.stringify(ld)).not.toMatch(/rating|review/i);
    }
  });
});

suite('usual mistakes', () => {
  const of = (id: string) => slipsOf(FRAMES.find((f) => f.id === id)!);
  it('are about the structure of the page', () => {
    expect(of('end-up')[0]).toMatchObject({ wrong: 'ended up to sit', right: 'ended up sitting' });
    expect(of('it-takes')[0].right).toBe('it took me an');
  });
  it('leave out what is right English by itself', () => {
    expect(of('have-to').map((x) => x.wrong)).not.toContain('have to');
  });
  it('are there for nearly every structure', () => {
    expect(FRAMES.filter((f) => !slipsOf(f).length).length).toBeLessThanOrEqual(4);
  });
});

suite('what search engines are told', () => {
  it('lists every page once in the sitemap, and robots.txt names it', () => {
    const urls = [...files.find((f) => f.path === 'sitemap.xml')!.content.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
    expect(urls).toEqual([SITE_URL, pageUrl(), ...groupsOf().flatMap((g) => g.pages.map((p) => pageUrl(p.slug)))]);
    expect(robots).toContain(`Sitemap: ${SITE_URL}sitemap.xml`);
  });
  it('gives index.html words to read without scripts', () => {
    const { ld, noscript } = homeExtras('Tên', 'Một câu "nói" về app');
    expect(JSON.parse(ld)['@graph'][0]).toMatchObject({ '@type': 'WebSite', url: SITE_URL });
    expect(noscript).toContain(`href="${PAGES_DIR}/"`);
    expect(noscript).toContain(listTitle());
  });
  it('is not covered by an address of the old site', () => {
    expect(oldLinks.split(/\r?\n/).filter((x) => x.startsWith(PAGES_DIR))).toEqual([]);
  });

  it('never strikes out English that is right by itself', () => {
    const shown = FRAMES.flatMap((f) => slipsOf(f)).map((x) => x.wrong.toLowerCase());
    expect(shown.length).toBeGreaterThan(80);
    expect(shown).not.toContain('it is not too far');
    expect(shown).not.toContain('i look forward');
  });
});
