import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig(async ({ mode }) => {
  const plugins = [react(), tailwindcss()]

  // Dev-only: tags JSX elements with their source location so the preview's
  // element picker can map the DOM back to a file. Never used for production
  // builds, where it would leak source paths into the shipped HTML.
  if (mode !== 'production') {
    try {
      // @ts-expect-error - optional dev plugin, resolved at runtime
      const m = await import('./.vite-source-tags.js')
      plugins.push(m.sourceTags())
    } catch {
      // The plugin is optional; carry on without it.
    }
  }

  return { plugins }
})
