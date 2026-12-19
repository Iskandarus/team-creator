import { git, projectWithOrigin, removeTempFolders } from '../../support.mjs';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { absentKit, buildOn, loopOf, loopSpec, mergedTeam, specOn } from '../described-kit/support.mjs';
import { validProfile } from '../../../setup/kit-check/profile/format.mjs';
import { intoProfile, treeKit } from '../../setup/copied-into/support.mjs';
import { hasCreatorFolder, statusOf } from '../../setup/kit-check/named-kit.mjs';
import { describeProfile, lineOf, loopKit } from '../../setup/kit-profile/support.mjs';
import { assertNothingWritten, nameKitInSpecCopy, namedSetup } from '../../setup/named-kit/support.mjs';
import { lines, runSetup } from '../../setup/support.mjs';

after(removeTempFolders);

const LOOP_FILES = ['loop.sh', 'tasks.md'];
const LOOP_TEXTS = { 'loop.sh': '#!/bin/sh\n# runs until the stop word\n', 'tasks.md': '- [ ] one\n' };
const line = (index) => `kit profile: install.files[${index}] lies where the team keeps its own files.`;

/** The kit's own configuration file at `path`, held by its loop. */
const configAt = (path, held = 'loop.sh') => ({ config: { files: [held], file: { path, format: 'toml', values: [] } } });

/** The loop profile of `kit` copying the loop files and then `item`, with `capabilities` over its own. */
const copying = (kit, item, capabilities = {}) => loopOf(kit, { install: { way: 'copy', files: [...LOOP_FILES, item] }, capabilities });

const SAME_PATH = ['.claude/agents/loop.md', '.claude/agents/', '.Claude/Agents/x.md', '.claude', 'CLAUDE.md', 'Claude.md', 'CLAUDE.md.', 'autopilot.config.json', '.claude/settings.local.json', 'CLAUDE.local.md', '.claude/settings.json', '.claude/autopilot-team.lock.json', 'autopilot-kit.lock.json', '.gitignore', '.github/workflows/kit.yml', 'docs/workflow/kit.md', 'docs/', '.claude/', '.mcp.json/x.json'];

const INTO = { from: 'skill/loop/', to: 'tools/loop/' };

/** Each refused item by its name, with the profile of `kit` that copies it and the index it has in install.files. */
const REFUSED = [
  ...SAME_PATH.map((item) => [item, (kit) => copying(kit, item), 2]),
  ['loop/config.toml, the kit\'s own configuration', (kit) => copying(kit, 'loop/config.toml', configAt('loop/config.toml')), 2],
  ['skill/loop/config.toml copied into tools/loop/, the kit\'s own configuration', (kit) => intoProfile(kit, { install: { files: [INTO.from, `${INTO.from}config.toml`], into: INTO }, capabilities: configAt(`${INTO.to}config.toml`, `${INTO.from}loop.sh`) }), 1],
];

let built;
let merged;

before(() => {
  built = projectWithOrigin();
  merged = mergedTeam(specOn(loopKit()));
});

for (const [name, profileOf, index] of REFUSED) {
  test(`TC-copy-team-places-01 an install.files item of a copy that lands where the team keeps its files is refused before anything is fetched: ${name}`, async () => {
    const kit = absentKit();
    const profile = profileOf(kit);
    const refusal = line(index);

    const described = describeProfile(profile);
    assert.deepEqual([described.status, described.stdout, described.stderr, described.left], [1, lineOf({ ok: false, reason: refusal }), '', []]);

    const build = buildOn(built.repo, loopSpec({ source: kit.url, commit: kit.commit, profile }));
    assert.deepEqual([build.status, build.stdout, build.stderr], [1, '', `${refusal}\n`]);
    assert.deepEqual([statusOf(built.repo), hasCreatorFolder(built.repo), build.left], ['', false, []]);
    assert.deepEqual(git(['branch', '--list', '--format=%(refname:short)'], built.repo).split('\n'), ['main']);

    nameKitInSpecCopy(merged.repo, { source: kit.url, commit: kit.commit, profile });
    const fake = namedSetup();
    const run = await runSetup(merged.repo, fake.env);
    assert.equal(run.status, 1, run.stdout);
    assert.equal(lines(run.stderr).at(-1), refusal);
    assertNothingWritten(merged, fake);
  });
}

const TAKEN = ['.claude/skills/loop/SKILL.md', '.claude/rules/', '.claude/rules/kit.md', '.mcp.json', '.claude/CLAUDE.md', '.githooks/pre-commit', 'tools/loop/'];

test('TC-copy-team-places-01 an install.files item of a copy apart from the places of the team, a shared file among them, is taken', () => {
  const kit = treeKit({
    ...LOOP_TEXTS,
    '.claude/skills/loop/SKILL.md': '---\nname: loop\n---\n',
    '.claude/rules/kit.md': '# Kit rule\n',
    '.mcp.json': '{"mcpServers":{}}\n',
    '.claude/CLAUDE.md': '# Kit rules\n',
    '.githooks/pre-commit': '#!/bin/sh\n',
    'tools/loop/x.sh': '#!/bin/sh\n',
  });
  for (const item of TAKEN) {
    const described = describeProfile(copying(kit, item));

    assert.equal(described.status, 0, `${item}: ${described.stdout}${described.stderr}`);
    assert.equal(JSON.parse(described.stdout).ok, true, item);
    assert.deepEqual(described.left, [], item);
  }
});

const notPlain = (index) => `kit profile: install.files[${index}] is not a plain file of a project.`;

/** Holds describeProfile and the build to refusing the copy of `item` as install.files[2], not plain, with nothing fetched or left behind. */
function assertNotPlain(item) {
  const kit = absentKit();
  const profile = copying(kit, item);
  const refusal = notPlain(2);

  const described = describeProfile(profile);
  assert.deepEqual([described.status, described.stdout, described.stderr, described.left], [1, lineOf({ ok: false, reason: refusal }), '', []]);

  const build = buildOn(built.repo, loopSpec({ source: kit.url, commit: kit.commit, profile }));
  assert.deepEqual([build.status, build.stdout, build.stderr], [1, '', `${refusal}\n`]);
  assert.deepEqual([statusOf(built.repo), hasCreatorFolder(built.repo), build.left], ['', false, []]);
  assert.deepEqual(git(['branch', '--list', '--format=%(refname:short)'], built.repo).split('\n'), ['main']);
}

for (const item of ['CLAUDE~1.MD', '.CLAUD~1/agents/x.md', 'docs/notes.md.', 'skill/loop./x.md', 'aux.md', 'skill/com1/x.md']) {
  test(`TC-copy-team-places-08 an install.files item of a copy whose path in the project is not plain is refused before anything is fetched: ${item}`, () => assertNotPlain(item));
}

for (const item of ['nul .md', 'skill/CONOUT$/x.md', 'lpt1 .txt']) {
  test(`TC-windows-device-names-02 an install.files item of a copy holding a device name of Windows with spaces before its extension, or a console device, is refused before anything is fetched: "${item}"`, () => assertNotPlain(item));
}

test('TC-copy-team-places-08 an item that is not plain and lies in a place of the team keeps the line of the places, which are judged first', () => {
  const kit = absentKit();

  const described = describeProfile(copying(kit, 'CLAUDE.md.'));

  assert.deepEqual([described.status, described.stdout], [1, lineOf({ ok: false, reason: line(2) })]);
});

test('TC-copy-team-places-08 the taken items of TC-copy-team-places-01 stay taken by the profile reader', () => {
  const kit = absentKit();

  for (const item of TAKEN) assert.doesNotThrow(() => validProfile(copying(kit, item)), item);
});
