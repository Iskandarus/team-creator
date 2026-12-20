import { projectWithOrigin, removeTempFolders, sectionOf, specOf } from '../../support.mjs';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { validConfig } from '../../../.kit/kit/scripts/autopilot/config/load.mjs';
import { BOARD_TO_COME, withBoard } from '../../../build/render/config.mjs';
import { git, sectionText } from '../../edit/support.mjs';
import { CHOSEN, CONFIG, TEAM, assertStopped, proposedTeam, specWith } from './support.mjs';

after(removeTempFolders);

const STEP = 'node scripts/autopilot/skill.mjs tasks-at-once';
const limitOf = (count) => `The limit is ${count} at once. When the owner asks for another number, the Lead sets it itself with \`${STEP} <number>\`, and never on its own; \`${STEP} reset\` goes back to \`tasks.atOnce\` of \`autopilot.config.json\`, 3 when the file names none.`;
const parallel = (team) => sectionOf(team, 'Worktrees and parallel work');
const readByKit = (text) => validConfig(withBoard(JSON.parse(text), BOARD_TO_COME));

let usual;
const usualTeam = () => (usual ??= proposedTeam(specWith()));

for (const { atOnce, authors, count } of [{ atOnce: 5, authors: 'at most 5 authors', count: '5 tasks' }, { atOnce: 1, authors: 'at most 1 author', count: '1 task' }]) {
  test(`TC-tasks-at-once-01 the limit of ${count} at once reaches the configuration, the record, the team's document and the pull request`, () => {
    const { texts, record, body } = proposedTeam(specWith({ tasks: { atOnce } }));

    assert.deepEqual(JSON.parse(texts.get(CONFIG)).tasks, { atOnce });
    assert.equal(readByKit(texts.get(CONFIG)).tasks.atOnce, atOnce);
    assert.deepEqual(record.spec.tasks, { atOnce });
    const section = parallel(texts.get(TEAM));
    assert.ok(section.includes(`Several tasks run at once: ${authors}. A task starts`), section);
    assert.ok(section.includes(limitOf(count)), section);
    assert.ok(!texts.get(TEAM).includes('three authors'));
    assert.deepEqual(sectionText(body, CHOSEN).split('\n').filter(Boolean), [
      `### ${CHOSEN}`,
      `- Tasks at once: at most ${atOnce} (\`tasks.atOnce\` of \`autopilot.config.json\`). A number set later with \`tasks-at-once\` wins until its \`reset\`.`,
    ]);
  });
}

test("TC-tasks-at-once-02 the kit's own number is said and recorded, and not written into the configuration", () => {
  const { texts, record, body } = proposedTeam(specWith({ tasks: { atOnce: 3 } }));

  assert.equal(texts.get(CONFIG), usualTeam().texts.get(CONFIG));
  assert.equal('tasks' in JSON.parse(texts.get(CONFIG)), false);
  assert.equal(readByKit(texts.get(CONFIG)).tasks.atOnce, 3);
  const section = parallel(texts.get(TEAM));
  assert.ok(section.includes('Several tasks run at once: at most 3 authors. A task starts'), section);
  assert.ok(section.includes(limitOf('3 tasks')), section);
  assert.deepEqual(record.spec.tasks, { atOnce: 3 });
  assert.deepEqual([...texts].filter(([path, text]) => text !== usualTeam().texts.get(path)).map(([path]) => path), [TEAM]);
  assert.deepEqual(sectionText(body, CHOSEN).split('\n').filter(Boolean).slice(1), [
    "- Tasks at once: at most 3, the kit's own number, so `autopilot.config.json` names none. A number set later with `tasks-at-once` wins until its `reset`.",
  ]);
});

test('TC-tasks-at-once-02 a spec without the field gives the team and the pull request it gave before', () => {
  const { texts, record, body } = usualTeam();

  assert.equal('tasks' in record.spec, false);
  assert.ok(parallel(texts.get(TEAM)).includes('Several tasks run at once: at most three authors. A task starts'));
  assert.ok(!texts.get(TEAM).includes('tasks-at-once'));
  assert.ok(!body.includes(CHOSEN), body);
});

const REFUSED = [
  [5, 'team spec: tasks must be an object.'],
  [{}, 'team spec: tasks.atOnce is missing.'],
  [{ atOnce: 3, perRole: 1 }, 'team spec: tasks.perRole is not a field.'],
  ...[0, -1, 2.5, '5', null].map((atOnce) => [{ atOnce }, 'team spec: the configuration it gives is refused by the kit: autopilot.config.json: tasks.atOnce must be a whole number above 0.']),
];

for (const [tasks, line] of REFUSED) {
  test(`TC-tasks-at-once-03 a limit that does not fit stops the build with one line: ${JSON.stringify(tasks)}`, () => {
    assertStopped(specWith({ tasks }), line);
  });
}

/** A project whose main holds a configuration of its own, the one of a usual team with `changes`. */
function projectWithConfig(changes) {
  const project = projectWithOrigin();
  writeFileSync(join(project.repo, CONFIG), `${JSON.stringify({ ...JSON.parse(usualTeam().texts.get(CONFIG)), ...changes }, null, 2)}\n`);
  git(['add', '--', CONFIG], project.repo);
  git(['commit', '-q', '-m', 'Configure the autopilot'], project.repo);
  git(['push', '-q', 'origin', 'main'], project.repo);
  return project;
}

test('a first build that keeps the configuration of the project says the limit is not applied, unless that file holds it already', () => {
  const spec = { ...specOf('go-cli'), tasks: { atOnce: 5 } };
  const chosen = (changes) => sectionText(proposedTeam(spec, projectWithConfig(changes)).body, CHOSEN).split('\n').filter(Boolean).slice(1);

  assert.deepEqual(chosen({ tasks: { atOnce: 4 } }), ["- The project's own autopilot.config.json is kept, so these are not applied: tasks.atOnce: 5."]);
  assert.deepEqual(chosen({ tasks: { atOnce: 5 } }), ['- Tasks at once: at most 5 (`tasks.atOnce` of `autopilot.config.json`). A number set later with `tasks-at-once` wins until its `reset`.']);
});
