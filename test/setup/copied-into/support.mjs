// The kit whose files sit in skill/loop/ of its repository and are copied into .claude/skills/loop/ of the project, its profile INTO and the spec of a team on it.

import { git, tempFolder } from '../../support.mjs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { loopSpec } from '../../build/described-kit/support.mjs';
import { KitTree } from '../kit-check/tree.mjs';
import { KEYS } from '../kit-profile/support.mjs';

export const FROM = 'skill/loop/';
export const TO = '.claude/skills/loop/';
export const TEXTS = {
  'README.md': '# loop\n\nPut skill/loop/ where the agent loads its skills.\n',
  'skill/loop/SKILL.md': '---\nname: loop\n---\n\nRuns the loop until the stop word.\n',
  'skill/loop/loop.sh': '#!/bin/sh\n# runs until the stop word\n',
  'skill/loop/check.sh': '#!/bin/sh\n# checks the form of the files\n',
  'skill/loop/tasks.md': '- [ ] one\n',
};
export const RUNS = 'skill/loop/loop.sh';
export const COPIED = ['SKILL.md', 'check.sh', 'loop.sh', 'tasks.md'].map((name) => `${TO}${name}`);

/** A source with no tag: its commit A holds TEXTS and the texts of `extra` by their paths, loop.sh at mode 100755 and the rest at 100644; the tip of main, after A, drops loop.sh. */
export function intoKit(extra = {}) {
  const folder = tempFolder('copied-into-kit-');
  const work = join(folder, 'work');
  const bare = join(folder, 'kit.git');
  git(['init', '-q', '-b', 'main', work], folder);
  const tree = new KitTree(work, folder);
  tree.writeAll(new Map(Object.entries({ ...TEXTS, ...extra })));
  tree.indexInfo(tree.entries(RUNS).map(({ object }) => `100755 ${object}\t${RUNS}`));
  const commit = tree.commit();
  tree.remove(RUNS);
  const tip = tree.git(['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit-tree', tree.git(['write-tree']).trim(), '-p', commit, '-m', 'drop the loop']).trim();
  git(['update-ref', 'refs/heads/main', tip], work);
  git(['clone', '-q', '--bare', '--no-local', pathToFileURL(work).href, bare], folder);
  git(['config', 'uploadpack.allowAnySHA1InWant', 'true'], bare);
  return { bare, url: pathToFileURL(bare).href, commit, tip };
}

const command = (run, held) => ({ commands: [{ run, held }] });

/** The profile INTO of `kit` at its commit A, with `changes` over its fields, `install` over its install and `capabilities` over its own. */
export function intoProfile(kit, { install = {}, capabilities = {}, ...changes } = {}) {
  return {
    source: kit.url,
    pin: { commit: kit.commit },
    install: { way: 'copy', files: [FROM], into: { from: FROM, to: TO }, ...install },
    capabilities: {
      ...Object.fromEntries(KEYS.map((key) => [key, 'lacks'])),
      start: command(`bash ${TO}loop.sh`, RUNS),
      tasks: { files: [`${FROM}tasks.md`], words: { done: '[x]' }, entry: '- [ ] {title}' },
      formCheck: command(`bash ${TO}check.sh`, `${FROM}check.sh`),
      ...capabilities,
    },
    state: ['.loop/'],
    ...changes,
  };
}

/** The loop spec on `kit` at its commit A, described by INTO with `changes` as `intoProfile` takes them. */
export const intoSpec = (kit, changes) => loopSpec({ source: kit.url, commit: kit.commit, profile: intoProfile(kit, changes) });

/** INTO with `into` in place of its install.into. */
export const intoAt = (into) => ({ install: { into } });
