import { defineConfig } from 'vite'

// No GitHub Pages o site fica em /Patrol-game/; localmente fica na raiz.
export default defineConfig({
  base: process.env.GITHUB_PAGES ? '/Patrol-game/' : '/',
})
