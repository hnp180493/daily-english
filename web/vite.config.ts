/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  // relative links: the build works at the root of a site, in a folder of it, and behind a preview server
  base: './',
  // React changes rarely, the lessons and the app often: a new version leaves the other file in the browser's cache
  // (every sentence brings its hundreds of right answers, hence the size: some 360 kB sent)
  build: { chunkSizeWarningLimit: 1500, rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ }, { name: 'content', test: /src[\\/]content[\\/]/ }] } } } },
  test: { environment: 'node', include: ['src/**/*.test.ts'], maxWorkers: 2 },
})
