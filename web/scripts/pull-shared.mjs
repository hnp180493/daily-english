// Copies the AI layer of Nghe Nối Âm (src/core/ai, without its tests) as it is, so both apps talk to a provider the same way.
// Do not edit src/core/ai here: change it there, then run `npm run pull-shared -- <folder of nghe-noi-am-source>`.
import { cpSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';

const from = resolve(process.argv[2] ?? '../../nghe-noi-am-source');
const to = resolve('src/core/ai');
rmSync(to, { recursive: true, force: true });
cpSync(join(from, 'src/core/ai'), to, { recursive: true, filter: (f) => !/(\.test\.ts|aiTestUtils\.ts)$/.test(f) });
console.log(`src/core/ai copied from ${from}`);
