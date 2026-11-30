// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import vercel from '@astrojs/vercel';
import indexNow from './src/integrations/indexnow.mjs';
import { readdirSync, readFileSync } from 'node:fs';

// The live site serves from www (chelonlabs.com redirects to www.chelonlabs.com),
// so canonical URLs and the sitemap must use www too.
const SITE = 'https://www.chelonlabs.com';

// Blog posts marked `hidden: true` stay reachable but are kept out of the sitemap.
const blogDir = new URL('./src/content/blog/', import.meta.url);
const hiddenPosts = readdirSync(blogDir)
  .filter((f) => f.endsWith('.md'))
  .filter((f) => /^hidden:\s*true\s*$/m.test(readFileSync(new URL(f, blogDir), 'utf8')))
  .map((f) => `${SITE}/blog/${f.replace(/\.md$/, '')}`);

// IndexNow key. Not a secret: it's published at /<key>.txt so search engines
// can confirm the submissions come from this site.
const INDEXNOW_KEY = 'cde8c8b8735e9dfcdcca0fa270b9f9ad';

const isListed = (url) => !hiddenPosts.includes(url.replace(/\/$/, ''));

// https://astro.build/config
export default defineConfig({
  site: SITE,
  trailingSlash: 'never',
  adapter: vercel({
    webAnalytics: { enabled: true },
  }),
  integrations: [
    sitemap({ filter: isListed }),
    indexNow({ site: SITE, key: INDEXNOW_KEY, filter: isListed }),
  ],
});
