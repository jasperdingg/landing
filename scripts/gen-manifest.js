import { readdirSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { buildManifest } from './manifest.js';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const flowersDir = join(root, 'public', 'flowers');
if (!existsSync(flowersDir)) mkdirSync(flowersDir, { recursive: true });

const manifest = buildManifest(readdirSync(flowersDir));
writeFileSync(join(flowersDir, 'flowers.json'), JSON.stringify(manifest, null, 2));
console.log(`gen-manifest: wrote flowers.json with ${manifest.length} flower(s).`);
