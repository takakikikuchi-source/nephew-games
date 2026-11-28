// TypeScript の スクリプトを node で うごかす： node scripts/run-ts.mjs scripts/xxx.ts
import { build } from 'esbuild';
import path from 'node:path';
import os from 'node:os';
import { pathToFileURL } from 'node:url';
const entry = path.resolve(process.argv[2]);
const out = path.join(os.tmpdir(), `run-${path.basename(entry, '.ts')}-${Date.now()}.mjs`);
await build({ entryPoints: [entry], bundle: true, platform: 'node', format: 'esm', outfile: out, logLevel: 'warning' });
await import(pathToFileURL(out).href);
