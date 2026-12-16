// `npm run build:sdk`: the SDK for prototypes outside this repository.
//   release/prototypebench-sdk.js      one script for a plain HTML page
//   release/prototypebench-sdk-x.tgz   a package for projects with a bundler
//   release/example.html               a page that uses the script
import { execSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'vite';

const here = import.meta.dirname;
const release = join(here, '../../release');
const manifest = JSON.parse(readFileSync(join(here, 'package.json'), 'utf8'));
const work = mkdtempSync(join(tmpdir(), 'prototypebench-sdk-'));

const bundle = (entry, outDir, lib, rest = {}) =>
  build({
    configFile: false,
    root: here,
    logLevel: 'warn',
    build: { outDir, emptyOutDir: false, target: 'es2022', lib: { entry, ...lib }, ...rest },
  });

try {
  mkdirSync(release, { recursive: true });
  for (const name of readdirSync(release)) if (/^prototypebench-sdk-.*\.tgz$/.test(name)) rmSync(join(release, name));

  await bundle(join(here, 'src/index.ts'), release, { name: 'PrototypeBench', formats: ['iife'], fileName: () => 'prototypebench-sdk.js' });
  const script = join(release, 'prototypebench-sdk.js');
  writeFileSync(script, `/*! PrototypeBench SDK ${manifest.version} | MIT License | Copyright (c) 2026 madstone290 | https://github.com/madstone290/PrototypeBench */\n${readFileSync(script, 'utf8')}`);
  cpSync(join(here, 'example.html'), join(release, 'example.html'));

  await bundle(
    { index: join(here, 'src/index.ts'), react: join(here, 'src/react.ts') },
    work,
    { formats: ['es'] },
    { minify: false, rollupOptions: { external: ['react'] } },
  );
  execSync(`npx tsc -p "${here}" --noEmit false --declaration --emitDeclarationOnly --rootDir "${here}" --outDir "${join(work, 'types')}"`, { cwd: here, stdio: 'inherit' });
  for (const name of readdirSync(join(work, 'types/src'))) {
    // Node-style resolution wants the extension that bundlers let us leave out.
    const text = readFileSync(join(work, 'types/src', name), 'utf8').replace(/((?:from|import\()\s*['"]\.\/[\w-]+)(['"])/g, '$1.js$2');
    writeFileSync(join(work, name), text);
  }
  rmSync(join(work, 'types'), { recursive: true });

  cpSync(join(here, '../../LICENSE'), join(work, 'LICENSE'));
  const entry = (name) => ({ types: `./${name}.d.ts`, default: `./${name}.js` });
  const { name, version, license, type, peerDependencies, peerDependenciesMeta } = manifest;
  const published = { name, version, license, private: true, type, exports: { '.': entry('index'), './react': entry('react') }, peerDependencies, peerDependenciesMeta };
  writeFileSync(join(work, 'package.json'), `${JSON.stringify(published, null, 2)}\n`);
  execSync(`npm pack --silent --pack-destination "${release}"`, { cwd: work, stdio: 'inherit' });
} finally {
  rmSync(work, { recursive: true, force: true });
}
