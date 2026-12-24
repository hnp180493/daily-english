// Copies from Nghe Nối Âm, as they are: the AI layer (src/core/ai, without its tests), so both apps talk to a provider the same
// way, and the Google sign-in requests (src/core/cloud/auth.ts), so both understand the session they share.
// Do not edit those here: change it there, then run `npm run pull-shared -- <folder of nghe-noi-am-source>`.
import { cpSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';

const from = resolve(process.argv[2] ?? '../../nghe-noi-am-source');
const to = resolve('src/core/ai');
rmSync(to, { recursive: true, force: true });
cpSync(join(from, 'src/core/ai'), to, { recursive: true, filter: (f) => !/(\.test\.ts|aiTestUtils\.ts)$/.test(f) });
cpSync(join(from, 'src/core/cloud/auth.ts'), resolve('src/core/cloud/auth.ts'));
console.log(`src/core/ai and src/core/cloud/auth.ts copied from ${from}`);
