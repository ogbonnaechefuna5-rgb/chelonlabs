// @ts-check
/**
 * IndexNow: tells Bing (and other IndexNow search engines) about the site's
 * pages after each production build, so new and updated pages get crawled
 * within hours instead of waiting for the next routine crawl.
 *
 * - Runs only on Vercel production builds (VERCEL_ENV === "production"),
 *   so local builds and preview deploys never ping search engines.
 * - Never fails the build: errors are logged and ignored.
 * - The key file must exist at /<key>.txt (see public/).
 *
 * Spec: https://www.indexnow.org/documentation
 */

const ENDPOINT = 'https://api.indexnow.org/indexnow';

/**
 * @param {object} options
 * @param {string} options.site     e.g. "https://www.chelonlabs.com"
 * @param {string} options.key      IndexNow key (also served at /<key>.txt)
 * @param {(url: string) => boolean} [options.filter]  return false to skip a URL
 * @returns {import('astro').AstroIntegration}
 */
export default function indexNow({ site, key, filter = () => true }) {
  return {
    name: 'indexnow',
    hooks: {
      'astro:build:done': async ({ pages, logger }) => {
        if (process.env.VERCEL_ENV !== 'production') {
          logger.info('Skipping IndexNow (not a Vercel production build)');
          return;
        }

        const urls = pages
          .map(({ pathname }) => {
            const path = `/${pathname}`.replace(/\/+$/, '') || '/';
            return new URL(path, site).href.replace(/\/$/, path === '/' ? '/' : '');
          })
          .filter((url) => !/\/404$/.test(url))
          .filter(filter);

        if (urls.length === 0) {
          logger.info('IndexNow: no URLs to submit');
          return;
        }

        const { host } = new URL(site);
        try {
          const res = await fetch(ENDPOINT, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json; charset=utf-8' },
            body: JSON.stringify({
              host,
              key,
              keyLocation: `${site}/${key}.txt`,
              urlList: urls,
            }),
            signal: AbortSignal.timeout(15_000),
          });

          // 200 = OK, 202 = accepted (key validation pending)
          if (res.ok) {
            logger.info(`IndexNow: submitted ${urls.length} URLs (HTTP ${res.status})`);
          } else {
            const body = await res.text().catch(() => '');
            logger.warn(`IndexNow: HTTP ${res.status} ${body.slice(0, 200)}`);
          }
        } catch (err) {
          logger.warn(`IndexNow: request failed: ${err instanceof Error ? err.message : err}`);
        }
      },
    },
  };
}
