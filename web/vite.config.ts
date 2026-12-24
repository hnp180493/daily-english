/// <reference types="vitest/config" />
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig, runnerImport, type Plugin } from 'vite'

/** src/site/index.ts, as this file uses it (it is app code: loaded by Vite, not imported here). */
interface SiteModule {
  buildSite(input: { css: string; pageCss: string }): { path: string; content: string }[]
  homeExtras(title: string, description: string): { ld: string; noscript: string }
}

/** Pages for search engines and shared links: /mau-cau/, sitemap.xml and the words of index.html (SEO.md). Build only. */
function sitePages(): Plugin {
  const root = fileURLToPath(new URL('.', import.meta.url))
  let outDir = 'dist'
  let site: Promise<SiteModule> | undefined
  const load = () => (site ??= runnerImport<SiteModule>('/src/site/index.ts', { root, configFile: false, logLevel: 'error', server: { hmr: false, ws: false } }).then((r) => r.module))
  return {
    name: 'site-pages',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir)
    },
    transformIndexHtml: {
      order: 'pre',
      async handler(html) {
        const title = /<title>([^<]+)<\/title>/.exec(html)?.[1]
        const description = /<meta name="description" content="([^"]+)"/.exec(html)?.[1]
        if (!title || !description) throw new Error('index.html: thiếu <title> hoặc description (src/site cần cả hai)')
        const { ld, noscript } = (await load()).homeExtras(title, description)
        return [
          { tag: 'script', attrs: { type: 'application/ld+json' }, children: ld, injectTo: 'head' },
          { tag: 'noscript', children: noscript, injectTo: 'body' },
        ]
      },
    },
    async writeBundle(_options, bundle) {
      const css = Object.keys(bundle).filter((f) => f.endsWith('.css'))
      if (css.length !== 1) throw new Error(`Trang tĩnh cần đúng một file CSS của app, đang có ${css.length}`)
      const pageCss = await readFile(resolve(root, 'src/site/page.css'), 'utf8')
      const files = (await load()).buildSite({ css: css[0], pageCss })
      await Promise.all(files.map(async (f) => {
        const to = resolve(outDir, f.path)
        await mkdir(dirname(to), { recursive: true })
        await writeFile(to, f.content)
      }))
      this.info(`${files.length} file cho máy tìm kiếm`)
    },
  }
}

export default defineConfig({
  plugins: [react(), sitePages()],
  // relative links: the build works at the root of a site, in a folder of it, and behind a preview server
  base: './',
  // React changes rarely, the lessons and the app often: a new version leaves the other file in the browser's cache
  // (every sentence brings its hundreds of right answers, hence the size: some 360 kB sent)
  build: { chunkSizeWarningLimit: 1500, rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ }, { name: 'content', test: /src[\\/]content[\\/]/ }] } } } },
  // css: site.test.ts reads the stylesheets, which Vitest leaves empty otherwise
  test: { environment: 'node', include: ['src/**/*.test.ts'], maxWorkers: 2, css: true },
})
