import type { Plugin } from 'vite'

// Nuxt uses hash-only chunk names. Keep the lazily loaded globe identifiable
// in the Workbox manifest without changing names for the rest of the app.
export function globalConnectionsChunks(): Plugin {
  return {
    name: 'global-connections-chunks',
    apply: 'build',
    outputOptions(options) {
      const pattern = options.chunkFileNames
      if (!pattern) return
      options.chunkFileNames = (chunk) => {
        const filename =
          typeof pattern === 'function' ? pattern(chunk) : pattern
        const globe = chunk.moduleIds.some(
          (id) =>
            id.includes('/node_modules/three/') ||
            id.includes('/global-connections/earth/earth-renderer.ts') ||
            id.endsWith('/global-connections/GlobeView.vue'),
        )
        return globe
          ? filename.replace(/[^/]+$/, 'global-connections-$&')
          : filename
      }
      return options
    },
  }
}
