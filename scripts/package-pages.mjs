import { appendFile, cp, mkdir, rm, writeFile } from 'node:fs/promises';
import { createRequire, builtinModules } from 'node:module';
const require = createRequire(import.meta.url);
// Reuse the esbuild version installed by the pinned Wrangler dependency.
const { build } = createRequire(require.resolve('wrangler'))('esbuild');
await rm('dist/pages', { recursive: true, force: true });
await mkdir('dist/pages', { recursive: true });
await cp('dist/client', 'dist/pages', { recursive: true });
const pdfRoot = new URL('../node_modules/pdfjs-dist/', import.meta.url);
await mkdir('dist/pages/assets/pdfjs', { recursive: true });
await cp(
  new URL('build/pdf.worker.min.mjs', pdfRoot),
  'dist/pages/assets/pdfjs/pdf.worker.min.mjs',
);
for (const directory of ['cmaps', 'standard_fonts', 'wasm']) {
  await cp(new URL(directory, pdfRoot), `dist/pages/assets/pdfjs/${directory}`, {
    recursive: true,
  });
}

// Publish one module instead of a directory of separately attached RSC chunks.
await build({
  entryPoints: ['dist/server/index.js'],
  outfile: 'dist/pages/_worker.js',
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  target: 'es2022',
  conditions: ['workerd', 'browser'],
  minify: true,
  external: ['node:*', 'cloudflare:*', 'workerd:*'],
  plugins: [
    {
      name: 'node-builtins',
      setup(b) {
        b.onResolve({ filter: /.*/ }, (args) =>
          builtinModules.includes(args.path)
            ? {
                path: args.path.startsWith('node:') ? args.path : 'node:' + args.path,
                external: true,
              }
            : undefined,
        );
      },
    },
  ],
});
await writeFile(
  'dist/pages/_routes.json',
  JSON.stringify({
    version: 1,
    include: ['/*'],
    exclude: [
      '/_next/static/*',
      '/assets/*',
      '/icons/*',
      '/favicon.svg',
      '/manifest.webmanifest',
      '/sw.js',
      '/offline.html',
      '/offline',
      '/og-soralink.png',
      '/demo-profile-cover.svg',
      '/soralink-pack-hero.webp',
      '/licenses/*',
      '/landing/*',
    ],
  }),
);
// `_headers` only covers static assets; dynamic responses get the same
// protections in worker.ts before they leave the Worker.
await appendFile(
  'dist/pages/_headers',
  `/*
  Strict-Transport-Security: max-age=31536000; includeSubDomains
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  X-Frame-Options: SAMEORIGIN
  Content-Security-Policy: base-uri 'self'; object-src 'none'; frame-ancestors 'self'; form-action 'self'
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()
`,
);
console.log('Application Pages prête : dist/pages');
