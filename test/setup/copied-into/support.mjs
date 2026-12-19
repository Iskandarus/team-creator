// The kit whose files sit in skill/loop/ of its repository and are copied into .claude/skills/loop/ of the project, its profile INTO and the spec of a team on it.

import { git, tempFolder } from '../../support.mjs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { loopSpec, specOn } from '../../build/described-kit/support.mjs';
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

const run = (bare, args, input) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd: bare, input, encoding: 'utf8' }).trim();

/** The tree object in `bare` of `folder`, a map of each name to its text or to a map of its own, the paths of `runs` at mode 100755; made by mktree, which takes names Windows reads as other names. */
function treeObject(bare, folder, runs, prefix = '') {
  const entries = [...folder].map(([name, value]) => {
    const path = `${prefix}${name}`;
    if (value instanceof Map) return `040000 tree ${treeObject(bare, value, runs, `${path}/`)}\t${name}`;
    return `${runs.includes(path) ? '100755' : '100644'} blob ${run(bare, ['hash-object', '-w', '--stdin'], value)}\t${name}`;
  });
  return run(bare, ['mktree'], `${entries.join('\n')}\n`);
}

/** The folders of `texts`, each path split at its slashes into maps. */
function foldersOf(texts) {
  const top = new Map();
  for (const [path, text] of Object.entries(texts)) {
    const parts = path.split('/');
    const folder = parts.slice(0, -1).reduce((at, part) => (at.has(part) ? at : at.set(part, new Map())).get(part), top);
    folder.set(parts.at(-1), text);
  }
  return top;
}

/** A bare source with no tag whose one commit, the tip of main, holds the texts of `texts` by their paths, those of `runs` at mode 100755 and the rest at 100644, names Windows reads as other names included. */
export function treeKit(texts, runs = []) {
  const bare = join(tempFolder('copied-into-tree-'), 'kit.git');
  git(['init', '-q', '--bare', '-b', 'main', bare], dirname(bare));
  const commit = run(bare, ['commit-tree', treeObject(bare, foldersOf(texts), runs), '-m', 'kit']);
  run(bare, ['update-ref', 'refs/heads/main', commit]);
  git(['config', 'uploadpack.allowAnySHA1InWant', 'true'], bare);
  return { bare, url: pathToFileURL(bare).href, commit };
}

/** The loop spec on `kit`, copied at its own paths, with its loop at `loop`. */
export const loopAt = (kit, loop) => specOn(kit, {
  install: { way: 'copy', files: [loop, 'tasks.md'] },
  capabilities: { start: { commands: [{ run: `./${loop}`, held: loop }] } },
  beyond: [{ name: 'stop word', sentence: 'The loop ends at the stop word.', run: `./${loop} --stop`, held: loop }],
});
