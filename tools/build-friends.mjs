// Builds drop friends into a folder: node tools/build-friends.mjs --out <dir> [keyword ...].
// With no keywords it builds every friend tools/build-druplicon.mjs lists (--list). The Avatar
// module itself ships only the Druplicon and the Pink Druplicon (npm run build:friends); the
// others are presets other modules build into their own folders (Avatar Space ships the spaces').
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const builder = path.join(path.dirname(fileURLToPath(import.meta.url)), 'build-druplicon.mjs');
const outAt = process.argv.indexOf('--out');
if (outAt < 0) {
  console.error('Usage: node tools/build-friends.mjs --out <dir> [keyword ...]');
  process.exit(1);
}
const out = process.argv[outAt + 1];
const asked = process.argv.slice(2).filter((arg, i, all) => arg !== '--out' && all[i - 1] !== '--out');
const keys = asked.length ? asked : execFileSync(process.execPath, [builder, '--list'], { encoding: 'utf8' })
  .trim().split('\n').map((line) => line.split('\t')[0]);
for (const key of keys) {
  execFileSync(process.execPath, [builder, '--friend', key, '--out', out], { stdio: 'inherit' });
}
