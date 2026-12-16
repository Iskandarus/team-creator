import { FROM, intoKit, intoProfile, treeKit } from './support.mjs';
import assert from 'node:assert/strict';
import { appendFileSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { commitFiles, goProject, loopOf, loopSpec, mergedTeam } from '../../build/described-kit/support.mjs';
import { commonDir, git, removeTempFolders, tempFolder } from '../../support.mjs';
import { bytesAt } from '../copied-kit/support.mjs';
import { assertNothingWritten, nameKitInSpecCopy, namedSetup } from '../named-kit/support.mjs';
import { lines, runSetup } from '../support.mjs';

after(removeTempFolders);

const LOOP_TEXTS = { 'loop.sh': '#!/bin/sh\n# runs until the stop word\n', 'tasks.md': '- [ ] one\n' };
const RULES = '.claude/CLAUDE.md';
const OWN = '# The project keeps its own rules\n';
const KEEP = 'the owner keeps this\n';

const stopLine = (kit, paths) => `the kit at ${kit.commit} of ${kit.url} cannot be copied, and nothing was written: it copies ${paths}, files of the team, which change only through the creator's edit`;

/** The loop spec on `kit` copying the loop files and `items`, with `capabilities` over its own. */
const copyingSpec = (kit, items, capabilities = {}) => loopSpec({ source: kit.url, commit: kit.commit, profile: loopOf(kit, { install: { way: 'copy', files: ['loop.sh', 'tasks.md', ...items] }, capabilities }) });

/** A kit of the loop files with `text` at `path`, and a script under bin/. */
const kitWith = (path, text) => treeKit({ ...LOOP_TEXTS, [path]: text, 'bin/run.sh': '#!/bin/sh\n' }, ['loop.sh']);

/** The merged team of a project that had its own CLAUDE.md before the build, so the record lists .claude/CLAUDE.md, on the loop kit copying `path` and bin/. */
function teamKeepingItsRules(kit, path) {
  const project = goProject();
  commitFiles(project.repo, { 'CLAUDE.md': OWN }, 'Add the rules of the project');
  return mergedTeam(copyingSpec(kit, [path, 'bin/']), project);
}

/** Runs the setup on `project` and holds it to stopping with `line` last on stderr, having written nothing. */
async function assertStopsWith(project, line) {
  const stopped = { ...project, main: git(['rev-parse', 'main'], project.repo) };
  const fake = namedSetup();

  const run = await runSetup(project.repo, fake.env);

  assert.equal(run.status, 1, run.stdout);
  assert.equal(lines(run.stderr).at(-1), line);
  assertNothingWritten(stopped, fake);
}

test('TC-copy-team-places-02 a copy onto the .claude/CLAUDE.md the record lists stops before the link and other-bytes stops, and with equal bytes too', async () => {
  const kit = kitWith(RULES, '# Kit rules\n');
  const project = teamKeepingItsRules(kit, RULES);
  const { repo } = project;
  appendFileSync(join(commonDir(repo), 'info', 'exclude'), '/bin\n');
  const outside = tempFolder('copy-team-places-outside-');
  writeFileSync(join(outside, 'keep.txt'), KEEP);
  symlinkSync(outside, join(repo, 'bin'), 'junction');

  await assertStopsWith(project, stopLine(kit, RULES));

  assert.deepEqual(readdirSync(outside), ['keep.txt']);
  const equal = kitWith(RULES, bytesAt(repo, 'main', RULES));
  nameKitInSpecCopy(repo, copyingSpec(equal, [RULES, 'bin/']).kit);

  await assertStopsWith(project, stopLine(equal, RULES));
});

for (const [name, path] of [['the same name', RULES], ['another case', '.claude/claude.md']]) {
  test(`TC-copy-team-places-02 a copy onto a path the record lists stops after the owner deleted that file on main: ${name}`, async () => {
    const kit = kitWith(path, '# Kit rules\n');
    const project = teamKeepingItsRules(kit, path);
    git(['rm', '-q', '--', RULES], project.repo);
    git(['commit', '-q', '-m', 'Drop the rules aside'], project.repo);
    git(['push', '-q', 'origin', 'main'], project.repo);

    await assertStopsWith(project, stopLine(kit, path));
  });
}

test("TC-copy-team-places-02 a kit copied into tools/loop/ whose tree holds the kit's own configuration the build wrote and recorded stops, naming its path in the project", async () => {
  const kit = intoKit({ [`${FROM}config.toml`]: 'name = "loop"\n' });
  const capabilities = {
    start: { commands: [{ run: 'bash tools/loop/loop.sh', held: `${FROM}loop.sh` }] },
    formCheck: { commands: [{ run: 'bash tools/loop/check.sh', held: `${FROM}check.sh` }] },
    config: { files: [`${FROM}loop.sh`], file: { path: 'tools/loop/config.toml', format: 'toml', values: [{ key: 'name', answer: 'project.name' }] } },
  };
  const profile = intoProfile(kit, { install: { into: { from: FROM, to: 'tools/loop/' } }, capabilities });
  const project = mergedTeam(loopSpec({ source: kit.url, commit: kit.commit, profile }));
  assert.ok(git(['ls-files', 'tools/loop/config.toml'], project.repo).length > 0);

  await assertStopsWith(project, stopLine(kit, 'tools/loop/config.toml'));
});

