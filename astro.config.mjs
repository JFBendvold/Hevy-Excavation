import { defineConfig, envField } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';

export default defineConfig({
  // No image service and no sessions: the site uses neither, and sessions would come with a database.
  adapter: cloudflare({ imageService: 'passthrough' }),
  session: false,
  devToolbar: { enabled: false },
  env: {
    schema: {
      HEVY_CLIENT_ID: envField.string({ context: 'server', access: 'secret', optional: true }),
      HEVY_CLIENT_SECRET: envField.string({ context: 'server', access: 'secret', optional: true }),
    },
  },
});
