import { defineConfig } from 'astro/config'

export default defineConfig({
  site: 'https://sweep.markjaquith.com',
  devToolbar: { enabled: false },
  integrations: [{
    name: 'sweep-line-studio',
    hooks: {
      'astro:config:setup'({ command, injectRoute }) {
        if (command !== 'dev') return
        injectRoute({ pattern: '/studio/stresses', entrypoint: './src/studio/stresses.ts' })
      },
    },
  }],
})
