import { VARIANTS, deadLinks, documentsOf, emptySections, scan, teamOn, unfilled } from '../support.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { teamFiles } from '../../../../build/render/files.mjs';
import { validSpec } from '../../../../build/spec/validate.mjs';
import { CLONE, sectionOf } from '../../../support.mjs';
import { SPECS } from '../default-team.mjs';
import { NAMES } from '../names.mjs';
import { lastStep, loop, loopWith, loopWithRoadmap, loopWithoutWords } from './support.mjs';

const TEAM = 'docs/workflow/team.md';
const WRITTEN = ['core', 'docs', 'fixer', 'reviewer', 'test-designer'].map((name) => `.claude/agents/${name}.md`)
  .concat('CLAUDE.md', TEAM, 'docs/workflow/autopilot.md', 'docs/workflow/autopilot/failure-block.md');
const DEFAULT_KIT = [/scripts\//, /skill\.mjs/, /issue/i, /`autopilot` skill/, /`ready`/, /cloud/i, /references\/quality/];

const orderOf = (team) => sectionOf(team.get(TEAM), 'The order of a change');
const linesWith = (team, pattern) => [...documentsOf(team)].flatMap(([path, text]) => text.split('\n').filter((line) => pattern.test(line)).map((line) => `${path}: ${line}`));
const countOf = (text, heading) => text.split('\n').filter((line) => line === `## ${heading}`).length;

for (const [variant, spec] of Object.entries(VARIANTS)) {
  test(`TC-other-kit-words-01 a team on a kit with the core alone has its documents with that kit's commands and nothing of the default kit, channel ${variant}`, () => {
    const profile = loop();

    const team = teamFiles(spec, { profile });

    assert.deepEqual([...documentsOf(team).keys()].sort(), [...WRITTEN].sort());
    for (const name of ['`./loop.sh`', '`tasks.md`']) assert.ok(team.get('CLAUDE.md').includes(name), name);
    const steps = orderOf(team).split('\n').filter((line) => /^\d+\. /.test(line));
    assert.ok(steps[0].startsWith('1. The Lead takes the next task from the task list (`tasks.md`)'), steps[0]);
    assert.ok(steps.at(-1).includes("After the owner's merge the task is marked `[x]` in the task list."), steps.at(-1));
    assert.deepEqual(DEFAULT_KIT.flatMap((name) => linesWith(team, name)), []);
    assert.deepEqual(Object.keys(NAMES).flatMap((key) => scan(team, key, spec, profile)), []);
  });

  test(`TC-other-kit-words-03 a kit with no words of its own has tasks marked done, and one with them has its own, channel ${variant}`, () => {
    const plain = teamOn(spec, loopWithoutWords());
    const own = teamOn(spec, loopWith({ task: 'story', done: 'passed' }));

    assert.ok(lastStep(orderOf(plain)).includes('the task is marked done in the task list'));
    assert.ok(orderOf(plain).includes('The Lead takes the next task from the task list'));
    assert.ok(lastStep(orderOf(own)).includes('the story is marked `passed` in the task list'));
    assert.ok(orderOf(own).includes('The Lead takes the next story from the task list'));
    assert.ok(own.get('.claude/agents/core.md').includes("Read the story's test cases in `docs/cases/<slug>.md` of the branch"));
    assert.deepEqual([plain, own].flatMap((team) => linesWith(team, /undefined/)), []);
  });
}

for (const [variant, spec] of Object.entries(VARIANTS)) {
  test(`TC-other-kit-words-06 a finished task is marked by the Lead's last commit on its own branch, channel ${variant}`, () => {
    const marks = 'After the review has passed and before the owner is asked to merge, the Lead\'s last commit on the task\'s own branch marks the task `[x]` in the task list';
    const listed = teamOn(spec, loop());
    const ordered = teamOn(spec, loopWithRoadmap());
    const statuses = (team) => sectionOf(team.get(TEAM), 'Statuses');

    assert.ok(statuses(listed).includes(`${marks}, so the owner's merge puts that on \`main\`.`));
    assert.ok(statuses(ordered).includes(`${marks} and takes the row of the task out of \`tickets/ORDER.md\`, so the owner's merge puts that on \`main\`.`));
    assert.ok(!statuses(listed).includes('row'));
    for (const team of [listed, ordered]) {
      assert.ok(statuses(team).includes('A task with an open branch or pull request is in the work and is not taken again'));
      assert.deepEqual(linesWith(team, /next (?:task's )?branch/), []);
    }
  });
}

test('TC-other-kit-words-04 the documents of every model spec and recorded run are whole on a kit with the core alone', () => {
  assert.equal(SPECS.length, 9);

  const faults = SPECS.flatMap((path) => {
    const team = teamOn(validSpec(JSON.parse(readFileSync(join(CLONE, path), 'utf8'))), loop());
    const agents = [...team].filter(([file]) => file.startsWith('.claude/agents/'));
    assert.ok(agents.length >= 4, path);
    const sections = agents.flatMap(([file, text]) => ['Failure', 'Decisions first'].filter((heading) => countOf(text, heading) !== 1).map((heading) => `${file} has not one ${heading}`));
    return [...deadLinks(team), ...emptySections(team), ...unfilled(team), ...sections].map((fault) => `${path} ${fault}`);
  });

  assert.deepEqual(faults, []);
});

test('the test cases of a task live in a file of its branch on a kit that keeps its tasks outside GitHub issues', () => {
  const team = teamOn(VARIANTS.bot, loop());
  const named = (path) => team.get(path).includes('`docs/cases/<slug>.md`');

  assert.deepEqual(['CLAUDE.md', TEAM, '.claude/agents/core.md', '.claude/agents/reviewer.md'].filter((path) => !named(path)), []);
  assert.ok(sectionOf(team.get(TEAM), 'The Lead').includes('It writes no change itself but the test cases and the marks of the task list, and never starts'));
});
