import { FROM, RUNS, TEXTS, intoProfile, intoSpec, treeKit } from './support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { loopOf, loopSpec, mergedTeam } from '../../build/described-kit/support.mjs';
import { git, removeTempFolders } from '../../support.mjs';
import { bytesAt } from '../copied-kit/support.mjs';
import { assertNothingWritten, nameKitInSpecCopy, namedSetup } from '../named-kit/support.mjs';
import { lines, runSetup } from '../support.mjs';

after(removeTempFolders);

const LOOP_TEXTS = { 'loop.sh': '#!/bin/sh\n# runs until the stop word\n', 'tasks.md': '- [ ] one\n' };

/** A source in a tree mktree made whose files sit in skill/loop/, with `extra` beside them. */
const intoTree = (extra) => treeKit({ ...TEXTS, ...extra }, [RUNS]);

const cannot = (kit, problem) => `the kit at ${kit.commit} of ${kit.url} cannot be copied, and nothing was written: ${problem}`;

/** The merged team on `kit` described by `spec`, or `project`; runs the setup and holds it to stopping with `problem` last on stderr, having written nothing. */
async function assertStopsWith(kit, spec, problem, project = mergedTeam(spec)) {
  const fake = namedSetup();

  const run = await runSetup(project.repo, fake.env);

  assert.equal(run.status, 1, run.stdout);
  assert.equal(lines(run.stderr).at(-1), cannot(kit, problem));
  assertNothingWritten({ ...project, main: git(['rev-parse', 'main'], project.repo) }, fake);
}

/** The loop spec on a same-path kit of the loop files and `texts`, copying them and `items`. */
function samePath(texts, items) {
  const kit = treeKit({ ...LOOP_TEXTS, ...texts }, ['loop.sh']);
  return { kit, spec: loopSpec({ source: kit.url, commit: kit.commit, profile: loopOf(kit, { install: { way: 'copy', files: ['loop.sh', 'tasks.md', ...items] } }) }) };
}

const landOnOne = (file, path) => `${file} and ${path} land on one path of the project, a file and a folder, on a file system that ignores case`;

for (const [file, path] of [['skill/loop/A', 'skill/loop/a/x'], ['skill/loop/docs', 'skill/loop/Docs/x.md'], ['skill/loop/a/B', 'skill/loop/A/b/c']]) {
  test(`TC-copy-team-places-05 a file and a folder of one case-folded name in a kit copied into .claude/skills/loop/ stop the setup before any write: ${file} and ${path}`, async () => {
    const kit = intoTree({ [file]: 'file\n', [path]: 'under the folder\n' });

    await assertStopsWith(kit, intoSpec(kit), landOnOne(file, path));
  });
}

test('TC-copy-team-places-05 a file and a folder of one case-folded name in a same-path kit stop the setup before any write: bin and BIN/loop.sh', async () => {
  const { kit, spec } = samePath({ bin: 'file\n', 'BIN/loop.sh': '#!/bin/sh\n' }, ['bin', 'BIN/']);

  await assertStopsWith(kit, spec, landOnOne('bin', 'BIN/loop.sh'));
});

const notPlain = (path) => `it holds ${path} among the files its profile copies, which is not a plain file of a project`;

for (const path of ['skill/loop/notes.md.', 'skill/loop/notes.md ', 'skill/loop/sub./x.md', 'skill/loop/CLAUDE~1.MD']) {
  test(`TC-copy-team-places-06 a name Windows reads as another name in a kit copied into .claude/skills/loop/ stops the setup before any write: "${path}"`, async () => {
    const kit = intoTree({ [path]: 'another name\n' });

    await assertStopsWith(kit, intoSpec(kit), notPlain(path));
  });
}

test('TC-copy-team-places-06 a short name in a same-path kit that copies .claude/skills/loop/ stops the setup before any write', async () => {
  const path = '.claude/skills/loop/AGENT~1.MD';
  const { kit, spec } = samePath({ '.claude/skills/loop/SKILL.md': '---\nname: loop\n---\n', [path]: 'a short name\n' }, ['.claude/skills/loop/']);

  await assertStopsWith(kit, spec, notPlain(path));
});

for (const path of ['skill/loop/con .txt', 'skill/loop/NUL  .md', 'skill/loop/aux .d/x.md', 'skill/loop/CONIN$', 'skill/loop/conout$.log', 'skill/loop/conin$ .txt']) {
  test(`TC-windows-device-names-01 a device name of Windows with spaces before its extension, or a console device, in a kit copied into .claude/skills/loop/ stops the setup before any write: "${path}"`, async () => {
    const kit = intoTree({ [path]: 'a device\n' });

    await assertStopsWith(kit, intoSpec(kit), notPlain(path));
  });
}

for (const path of ['skill/loop/COM\u00b9', 'skill/loop/lpt\u00b3.txt', 'skill/loop/caf\u00e9.md']) {
  test(`TC-copy-team-places-07 a name with a character outside printable ASCII in a kit copied into .claude/skills/loop/ stops the setup before any write: ${JSON.stringify(path)}`, async () => {
    const kit = intoTree({ [path]: 'not plain ASCII\n' });

    await assertStopsWith(kit, intoSpec(kit), notPlain(path));
  });
}

const SETTINGS = 'tools/loop/settings.toml';

/** The spec on `kit` copying skill/loop/ into tools/loop/, whose own configuration the build writes at SETTINGS. */
const settingsSpec = (kit) => loopSpec({
  source: kit.url,
  commit: kit.commit,
  profile: intoProfile(kit, {
    install: { into: { from: FROM, to: 'tools/loop/' } },
    capabilities: {
      start: { commands: [{ run: 'bash tools/loop/loop.sh', held: `${FROM}loop.sh` }] },
      formCheck: { commands: [{ run: 'bash tools/loop/check.sh', held: `${FROM}check.sh` }] },
      config: { files: [`${FROM}loop.sh`], file: { path: SETTINGS, format: 'toml', values: [{ key: 'name', answer: 'project.name' }] } },
    },
  }),
});

test("TC-copy-team-places-07 a long s that folds onto the kit's recorded configuration, with the build's bytes, stops the setup as a name that is not plain", async () => {
  const project = mergedTeam(settingsSpec(intoTree({})));
  const path = `${FROM}\u017fettings.toml`;
  const kit = intoTree({ [path]: bytesAt(project.repo, 'main', SETTINGS) });
  const spec = settingsSpec(kit);
  nameKitInSpecCopy(project.repo, spec.kit);

  await assertStopsWith(kit, spec, notPlain(path), project);
});
