// The hash of SKILL.md, guide.md, references/ and build/interview/, recorded with each run.

import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const CREATOR = fileURLToPath(new URL('../', import.meta.url));

function filesUnder(folder) {
  return readdirSync(folder).flatMap((name) => (statSync(join(folder, name)).isDirectory() ? filesUnder(join(folder, name)) : [join(folder, name)]));
}

export function creatorTexts(creator = CREATOR) {
  const files = [join(creator, 'SKILL.md'), join(creator, 'guide.md'), ...filesUnder(join(creator, 'references')), ...filesUnder(join(creator, 'build', 'interview'))];
  const hash = createHash('sha256');
  for (const file of files.map((path) => relative(creator, path).split('\\').join('/')).sort()) hash.update(`${file}\n${readFileSync(join(creator, file), 'utf8').replace(/\r\n/g, '\n')}\n`);
  return hash.digest('hex');
}
