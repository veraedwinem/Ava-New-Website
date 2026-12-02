// @ts-check
import { defineConfig } from 'astro/config';
import { fileURLToPath } from "node:url";
import tailwind from '@astrojs/tailwind';
import sitemap from '@astrojs/sitemap';
import vercel from "@astrojs/vercel";

import react from '@astrojs/react';

// https://astro.build/config
export default defineConfig({
  output: 'server',
  adapter: vercel(),
  // Reconstruct the public URL behind Vercel without trusting arbitrary hosts.
  security: {
    checkOrigin: true,
    allowedDomains: [
      { protocol: 'https', hostname: 'alianzava.com' },
      { protocol: 'https', hostname: 'www.alianzava.com' },
    ],
  },
  vite: {
    resolve: {
      alias: {
        '@': fileURLToPath(new URL("./src", import.meta.url)),
      },
    },
  },
  site: 'https://alianzava.com/', // Replace with your site URL
  integrations: [tailwind(), sitemap(), react()],
  markdown: {
    shikiConfig: {
      theme: 'github-light',
      wrap: true
    }
  }
});