import { defineConfig, envField } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';

export default defineConfig({
  adapter: cloudflare(),
  devToolbar: { enabled: false },
  env: {
    schema: {
      HEVY_CLIENT_ID: envField.string({ context: 'server', access: 'secret', optional: true }),
      HEVY_CLIENT_SECRET: envField.string({ context: 'server', access: 'secret', optional: true }),
    },
  },
});
