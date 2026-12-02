import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const projectRoot = fileURLToPath(new URL('.', import.meta.url))

// The React app lives in client/. The config stays at the project root so
// `vite` and the Express dev server both find it from the folder npm runs in.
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

  return {
    root: path.join(projectRoot, 'client'),
    // There is one node_modules folder, at the project root.
    cacheDir: path.join(projectRoot, 'node_modules', '.vite'),
    plugins,
  }
})
