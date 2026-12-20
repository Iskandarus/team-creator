import { removeTempFolders } from '../../support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { heavyRunLines } from '../../../build/render/kit/heavy-runs.mjs';
import { shippedProfile } from '../../../setup/kit-check/profile/shipped.mjs';
import { cloudsIn, ownersPages } from '../../../setup/kit-check/settings/clouds.mjs';
import { loopKit } from '../../setup/kit-profile/support.mjs';
import { readPinned } from '../../../setup/kit-check/pin.mjs';
import { forkKit } from '../../setup/kit-check/named-kit.mjs';
import { swap } from '../../setup/kit-check/support.mjs';
import { proposedTeam } from '../kit-settings/support.mjs';
import { NOT_SET_UP, listedWith, placeIn, waitingSpec } from './support.mjs';

after(removeTempFolders);

const GUIDE = '.claude/skills/autopilot/references/remote-checks.md';
const PAGES = '.claude/skills/autopilot/references/clouds/';
const EXAMPLE = '# Example Cloud\n\nRuns a check in a container.\n\n## What the owner sets up\n\nA cluster and a bucket.\n\n## Its sizes\n\nTwo.\n';
const SCRIPT = '# A script of your own\n\nRuns a command of the project.\n';
const steps = 'A cluster and a bucket.';
const REMOTE_BY_HAND = 'completes `remote` in `autopilot.config.json` as that page says';
const SWITCH_BY_HAND = '- To switch, once `remote` is complete, change `checks.runOn` in `autopilot.config.json` from `local` to `hybrid` in a pull request.';
const setUpFrom = (pages) => `- To set it up, the owner picks one of the clouds, takes the steps under "What the owner sets up" of its page, ${pages}, and ${REMOTE_BY_HAND}.`;

/** The fork whose page on the checks in the cloud names none, with `pages`, by their file name, alone in the folder beside it. */
const pagedKit = (pages) => forkKit((tree) => {
  tree.edit(`kit/${GUIDE}`, (text) => swap(text, /^# Remote checks on .+$/m, '# Remote checks'));
  if (tree.paths(`kit/${PAGES}`).length > 0) tree.remove(`kit/${PAGES}`);
  for (const [name, text] of Object.entries(pages)) tree.write(`kit/${PAGES}${name}`, text);
});

/** A kit's files as the reader of the clouds takes them, from a map of path to text. */
const filesOf = (texts) => ({
  entryOf: (path) => (path in texts ? { bytes: Buffer.from(texts[path]) } : undefined),
  pathsIn: (folder) => Object.keys(texts).filter((path) => path.startsWith(folder)),
});

test('TC-heavy-runs-07 a kit with a page per cloud offers the cloud whose page holds the steps of the owner, and the pull request names that page', () => {
  const { url } = pagedKit({ 'example.md': EXAMPLE, 'command.md': SCRIPT });

  const { status, answer } = listedWith(['--from', url, '--ref', 'v3']);
  assert.equal(status, 0);
  assert.deepEqual(answer.clouds, [{ name: 'Example Cloud', steps }]);

  const said = placeIn(proposedTeam(waitingSpec({ kit: { source: url, ref: 'v3' } })).body);
  assert.equal(said.length, 3);
  assert.ok(said[1].includes(`of \`${PAGES}example.md\`, which comes with the kit,`), said[1]);
  assert.ok(!said.join('\n').includes('remote-checks.md'), said[1]);
});

test('a team on a kit with several clouds has the owner pick one and complete its section by hand before the switch', () => {
  const { url } = pagedKit({ 'a.md': EXAMPLE, 'b.md': EXAMPLE.replace('Example Cloud', 'Second Cloud') });

  const said = placeIn(proposedTeam(waitingSpec({ kit: { source: url, ref: 'v3' } })).body);

  assert.deepEqual(said, [NOT_SET_UP[0], setUpFrom(`\`${PAGES}a.md\` or \`${PAGES}b.md\`, which come with the kit`), SWITCH_BY_HAND]);
});

test('the pages of several clouds are named in the repository of a kit that installs itself, and beside a kept configuration too', () => {
  const build = { cloudSteps: ['a.md', 'b.md'] };
  const ownWay = { ...shippedProfile(), install: { way: 'command' } };
  const kept = { ...build, settingsNotApplied: ['checks.runOn'], heavyRunsNotApplied: { runOn: true, remote: false, unmarked: [], onlyThere: [] } };

  assert.equal(heavyRunLines(waitingSpec(), build, ownWay)[1], setUpFrom("`a.md` or `b.md` in the kit's repository"));
  assert.deepEqual(heavyRunLines(waitingSpec(), kept, shippedProfile()).slice(1), [setUpFrom('`a.md` or `b.md`, which come with the kit')]);
});

test('a kit with several clouds names the page of each, and the pages are those of the folder itself', () => {
  const files = filesOf({
    [GUIDE]: '# Remote checks\n',
    [`${PAGES}b.md`]: EXAMPLE.replace('Example Cloud', 'Second Cloud'),
    [`${PAGES}a.md`]: EXAMPLE,
    [`${PAGES}old/c.md`]: EXAMPLE,
    [`${PAGES}notes.txt`]: EXAMPLE,
  });

  assert.deepEqual(cloudsIn(files).map(({ name }) => name), ['Example Cloud', 'Second Cloud']);
  assert.deepEqual(ownersPages(files), [`${PAGES}a.md`, `${PAGES}b.md`]);
  assert.deepEqual(ownersPages(filesOf({})), [GUIDE]);
});

test('a page whose file name is not plain is none, since the names reach the pull request', () => {
  const names = ['a\nb.md', 'a`b.md', 'a b.md', 'a.md\n', 'c](d).md', 'plain_1.page-x.md'];
  const files = filesOf(Object.fromEntries(names.map((name) => [`${PAGES}${name}`, EXAMPLE])));

  assert.equal(cloudsIn(files).length, 1);
  assert.deepEqual(ownersPages(files), [`${PAGES}plain_1.page-x.md`]);
});

test('a kit read with no manifest gives the texts of a folder asked for by its name', () => {
  const kit = loopKit({ paths: { list: 'pages/tasks.md' } });
  const { kit: files } = readPinned({ source: kit.url, pin: { commit: kit.commit }, install: { way: 'copy' } }, ['pages/']);

  assert.deepEqual([...files].filter(([, { bytes }]) => bytes !== undefined).map(([path]) => path), ['pages/tasks.md']);
});
