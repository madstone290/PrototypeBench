/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const FILE_NAME = 'PrototypeBench.html';

/** What ends up inside the page. Their licenses have to travel with it. */
const BUNDLED = [
  ['PrototypeBench', '../../LICENSE'],
  ['React, React DOM and Scheduler', '../../node_modules/react/LICENSE'],
  ['Lucide', '../../node_modules/lucide-react/LICENSE'],
  ['Pretendard', '../../node_modules/pretendard/dist/LICENSE.txt'],
] as const;

function licenses(): string {
  const texts = BUNDLED.map(([name, path]) => `${name}\n\n${readFileSync(new URL(path, import.meta.url), 'utf8').trim()}`);
  // Two hyphens in a row are not allowed in an HTML comment.
  return texts.join('\n\n==========\n\n').replace(/-{2,}/g, (line) => '='.repeat(line.length));
}

/**
 * Puts the script and styles inside the page, leaving one file that opens with
 * a double click: browsers do not load module scripts from disk.
 */
function singleFile(): Plugin {
  return {
    name: 'single-file',
    enforce: 'post',
    generateBundle(_, bundle) {
      const page = bundle['index.html'];
      if (page?.type !== 'asset') throw new Error('single-file: no index.html in the build');
      let html = String(page.source);
      for (const [name, file] of Object.entries(bundle)) {
        if (file === page) continue;
        const inlined =
          file.type === 'chunk'
            ? { tag: new RegExp(`<script[^>]*src="[^"]*${name}"[^>]*></script>`), text: `<script type="module">${file.code.replace(/<(?=\/script|!--)/gi, '\\x3c')}</script>` }
            : name.endsWith('.css')
              ? { tag: new RegExp(`<link[^>]*href="[^"]*${name}"[^>]*>`), text: `<style>${String(file.source)}</style>` }
              : null;
        if (!inlined || !inlined.tag.test(html)) throw new Error(`single-file: cannot inline ${name}`);
        html = html.replace(inlined.tag, () => inlined.text);
        delete bundle[name];
      }
      page.source = `${html.trimEnd()}\n<!--\n${licenses()}\n-->\n`;
      page.fileName = FILE_NAME;
    },
  };
}

export default defineConfig(({ mode }) => {
  // `npm run build:standalone`: one HTML file that needs no server.
  const standalone = mode === 'standalone';
  return {
    plugins: [react(), standalone && singleFile()],
    // One font file instead of 92 subsets, which would all end up inside the page.
    resolve: standalone
      ? { alias: { 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css': 'pretendard/dist/web/variable/pretendardvariable.css' } }
      : undefined,
    build: standalone ? { outDir: '../../release', emptyOutDir: false, assetsInlineLimit: Number.MAX_SAFE_INTEGER } : undefined,
    server: { port: 5180, strictPort: true },
    preview: { port: 4180, strictPort: true },
  };
});
