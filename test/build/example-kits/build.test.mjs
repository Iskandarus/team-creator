import { EXAMPLES, branchFiles, exampleProfile, exampleSpec, kitLineOf, namedByProfile } from './support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { validProfile } from '../../../setup/kit-check/profile/format.mjs';
import { buildOn, goProject, proposeOn } from '../described-kit/support.mjs';
import { VARIANTS, deadLinks, scanFiles } from '../kit-profile/support.mjs';
import { NAMES } from '../kit-profile/names.mjs';
import { describeProfile } from '../../setup/kit-profile/support.mjs';
import { removeTempFolders } from '../../support.mjs';
import { exampleKit } from './fixtures.mjs';

after(removeTempFolders);

const TEAM = 'docs/workflow/team.md';
const AGENTS = '.claude/agents/';
const NO_TESTERS = '- The kit has no testers, so `qa-desktop` is not in the team: the cases are proven by the tests the checks run.';
const BMAD_STATES = ['planned', 'backlog', 'in-progress', 'review', 'done', 'dropped'];
const NAMED_FOR = VARIANTS.bot;

const built = new Map();

/** The team built and proposed on the example `name` once per run: its kit, profile, what the check answers it lacks, the steps and the files of the branch. */
function teamOn(name) {
  if (!built.has(name)) {
    const kit = exampleKit(name);
    const raw = exampleProfile(name, kit);
    const { repo } = goProject();
    const build = buildOn(repo, exampleSpec(raw));
    const proposed = proposeOn(repo);
    const { lacks } = JSON.parse(describeProfile(raw).stdout);
    built.set(name, { kit, raw, profile: validProfile(raw), lacks, build, proposed, files: build.status === 0 ? branchFiles(repo) : new Map() });
  }
  return built.get(name);
}

const agentFiles = (files) => [...files].filter(([path]) => path.startsWith(AGENTS));

for (const name of EXAMPLES) {
  test(`TC-example-kit-profiles-02 a team built on the example profile of ${name} names nothing its kit lacks`, () => {
    const { kit, raw, profile, lacks, build, proposed, files } = teamOn(name);

    assert.equal(build.status, 0, build.stderr);
    assert.equal(proposed.status, 0, proposed.stderr);
    const scanned = lacks.filter((key) => key in NAMES);
    assert.deepEqual(scanned.flatMap((key) => scanFiles(files, key, NAMED_FOR, profile)), []);
    assert.deepEqual(scanned.flatMap((key) => NAMES[key].documents(NAMED_FOR)).filter((path) => files.has(path)), []);
    assert.deepEqual(['autopilot.config.json', '.mcp.json'].filter((path) => files.has(path)), []);
    assert.deepEqual(deadLinks(files), []);
    const pin = raw.pin.tag ?? raw.pin.commit;
    const commit = raw.pin.tag === undefined ? '' : `, the commit \`${kit.commit}\``;
    const { body } = proposed.pulls[0];
    assert.ok(kitLineOf(body).startsWith(`- The team runs on the kit \`${kit.url}\` at \`${pin}\`${commit}.`), kitLineOf(body));
    if (lacks.includes('testers')) {
      assert.ok(body.split('\n').includes(NO_TESTERS));
      assert.equal(files.has(`${AGENTS}qa-desktop.md`), false);
    }
    assert.deepEqual([build.left, proposed.left], [[], []]);
  });
}

test('TC-example-kit-profiles-03 the team on BMAD names its board states in order, says each part beyond once in team.md, and its agents name nothing of BMAD', () => {
  const { raw, build, files } = teamOn('bmad-method');

  assert.equal(build.status, 0, build.stderr);
  const team = files.get(TEAM);
  assert.deepEqual(Object.values(raw.capabilities.board.words), BMAD_STATES);
  assert.ok(team.includes(`\`${BMAD_STATES.join(', ')}\``), 'team.md names the states in code marks');
  const agents = agentFiles(files);
  assert.notDeepEqual(agents, []);
  for (const { sentence } of raw.beyond) {
    assert.equal(team.split(sentence).length, 2, `team.md says once: ${sentence}`);
    assert.deepEqual(agents.filter(([, text]) => text.includes(sentence)).map(([path]) => path), []);
  }
  const named = namedByProfile(raw);
  assert.deepEqual(agents.flatMap(([path, text]) => named.filter((name) => text.includes(name)).map((name) => `${path} ${name}`)), []);
});
