// Plain JavaScript on purpose: Node loads it directly, without transpiling TypeScript first,
// so the config also loads on hosts where Next's native compiler cannot read next.config.ts.
import { fileURLToPath } from "node:url";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

/** @type {import("next").NextConfig} */
const nextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Tailwind 4 runs through PostCSS (postcss.config.mjs) in both bundlers:
  // Turbopack for `npm run dev`, Webpack for `npm run build`.
  turbopack: {
    root: fileURLToPath(new URL(".", import.meta.url)),
  },
};

export default withNextIntl(nextConfig);
