import { git, runSetup, specOf } from '../support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { removeTempFolders } from '../../support.mjs';
import { mergedOn } from '../copied-kit/support.mjs';
import { fakeKit } from '../kit-check/support.mjs';
import { LOCK, STATIC_CHECK_LINE, assertNothingWritten, namedSetup, onBranch } from './support.mjs';

after(removeTempFolders);

const ANALYZE_SKILL = '.claude/skills/analyze-autopilot/SKILL.md';

let standIn;
const standInOnce = () => {
  if (standIn) return standIn;
  standIn = fakeKit('v2', { change: (tree) => tree.remove('kit/.claude/skills/analyze-autopilot/') });
  git(['tag', 'v10', 'v2'], standIn.bare);
  return standIn;
};

const OWNERS = [
  ['no --from', [], 'https://github.com/Iskandarus/autopilot-kit.git'],
  ['--from https://github.com/Iskandarus/autopilot-kit', ['--from', 'https://github.com/Iskandarus/autopilot-kit'], 'https://github.com/Iskandarus/autopilot-kit'],
  ['--from git@github.com:Iskandarus/autopilot-kit.git', ['--from', 'git@github.com:Iskandarus/autopilot-kit.git'], 'git@github.com:Iskandarus/autopilot-kit.git'],
];

for (const [name, args, source] of OWNERS) {
  test(`TC-named-kit-setup-04 a spelling of the owner's kit keeps today's path, the tag its team is written for and no check: ${name}`, async () => {
    const kit = standInOnce();
    const project = mergedOn(specOf('go-cli'), kit.url);
    const fake = namedSetup({ standIn: kit.url });

    const result = await runSetup(project.repo, fake.env, args);

    assert.equal(result.status, 0, result.stderr);
    const lock = JSON.parse(onBranch(project.repo, LOCK));
    assert.equal(lock.source, source);
    assert.equal(lock.tag, 'v10');
    assert.ok(!fake.model().pulls[0].body.includes(STATIC_CHECK_LINE), fake.model().pulls[0].body);
  });
}

const LOOKALIKES = [
  'https://github.com/Iskandarus/autopilot-kit-fork.git',
  'https://github.com/someone/autopilot-kit.git',
  'https://github.com.example.org/Iskandarus/autopilot-kit.git',
  'https://example.org/github.com/Iskandarus/autopilot-kit.git',
  'https://github.com/iskandarus/autopilot-kit.git',
  null,
];

for (const lookalike of LOOKALIKES) {
  test(`TC-named-kit-setup-04 a lookalike of the owner's kit is checked and stops with nothing written: ${lookalike ?? "the stand-in's own file URL"}`, async () => {
    const kit = standInOnce();
    const source = lookalike ?? kit.url;
    const project = mergedOn(specOf('go-cli'), kit.url);
    const fake = namedSetup({ standIn: kit.url, also: lookalike ? [lookalike] : [] });

    const result = await runSetup(project.repo, fake.env, ['--from', source]);

    assert.equal(result.status, 1, result.stdout + result.stderr);
    assert.equal(result.stdout, '');
    assert.equal(result.stderr, `the kit at v10 of ${source} is not fit to build a team, and nothing was written; it lacks:\n- ${ANALYZE_SKILL}\n`);
    assertNothingWritten(project, fake);
  });
}
