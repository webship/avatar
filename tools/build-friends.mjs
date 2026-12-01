// Builds every drop friend: node tools/build-friends.mjs (npm run build:friends). Each is built by
// tools/build-druplicon.mjs --friend <keyword>, which also lists them (--list).
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const builder = path.join(path.dirname(fileURLToPath(import.meta.url)), 'build-druplicon.mjs');
const keys = execFileSync(process.execPath, [builder, '--list'], { encoding: 'utf8' })
  .trim().split('\n').map((line) => line.split('\t')[0]);
for (const key of keys) {
  execFileSync(process.execPath, [builder, '--friend', key], { stdio: 'inherit' });
}
