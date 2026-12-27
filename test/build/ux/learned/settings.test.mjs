import { projectWithOrigin, removeTempFolders } from '../../../support.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { EDIT_BRANCH, sectionText, shown } from '../../../edit/support.mjs';
import { readItem } from '../../../../setup/kit-check/profile/items.mjs';
import { asInstalled } from '../../../../setup/kit-check/settings/held.mjs';
import { mergeBranch, teamOn } from '../../../setup/kit-version/support.mjs';
import { namedSetup } from '../../../setup/named-kit/support.mjs';
import { projectHolding } from '../../../setup/role-tier/support.mjs';
import { runSetup } from '../../../setup/support.mjs';
import { buildOn, commitFiles, proposeOn } from '../../described-kit/support.mjs';
import { buildAt, proposeAt } from '../../kit-version/support.mjs';
import { BRANCH, UI, rendered } from '../agents/support.mjs';
import { UX } from '../support.mjs';
import { LOADER_SETTINGS, NEEDED, lanternSet, loaderKit, passed } from './support.mjs';

after(removeTempFolders);

const OWN_CONFIG = 'lantern/config.json';
const CONFIG = 'autopilot.config.json';
const SCREENS = { folders: ['web/'], about: 'docs/ux/profile.md', learned: 'docs/ux/rules.md' };
const ANSWERS = { folders: ['web/'], profile: 'docs/ux/profile.md', rules: 'docs/ux/rules.md' };

const linesUnder = (body, heading) => sectionText(body, heading).split('\n').filter((line) => line.startsWith('- '));

test('TC-ux-learned-rules-05 the answers go into the fields the kit names in its own configuration', () => {
  const { repo } = projectWithOrigin();

  passed(buildOn(repo, UI(lanternSet())));

  assert.deepEqual(JSON.parse(readFileSync(join(repo, OWN_CONFIG), 'utf8')).screens, SCREENS);
});

test('TC-ux-learned-rules-05 a configuration in TOML gets them as a table', () => {
  const text = rendered(UI(lanternSet({}, 'toml'))).get('lantern/config.toml');

  assert.ok(text.endsWith('\n[screens]\nfolders = ["web/"]\nabout = "docs/ux/profile.md"\nlearned = "docs/ux/rules.md"\n'), text);
});

test('TC-ux-learned-rules-05 a UI whose folders the spec does not name leaves that field out', () => {
  const { folders, ...others } = SCREENS;

  assert.deepEqual(JSON.parse(rendered(UI(lanternSet(), { folders: null })).get(OWN_CONFIG)).screens, others);
});

test("TC-ux-learned-rules-05 the project's own configuration stays, and the pull request lists the fields it needs", () => {
  const own = '{ "name": "ours" }\n';
  const { repo } = projectWithOrigin();
  commitFiles(repo, { [OWN_CONFIG]: own }, 'Set the kit up');

  passed(buildOn(repo, UI(lanternSet())));
  const { pulls } = passed(proposeOn(repo));

  assert.equal(shown(repo, BRANCH, OWN_CONFIG).toString('utf8'), own);
  assert.deepEqual(linesUnder(pulls[0].body, NEEDED).filter((line) => line.includes('screens')), ['- `screens.folders`: `["web/"]`', '- `screens.about`: `"docs/ux/profile.md"`', '- `screens.learned`: `"docs/ux/rules.md"`']);
});

let made;
const kit = () => (made ??= loaderKit());

const uxAt = (repo, ref) => JSON.parse(shown(repo, ref, CONFIG)).ux;

test("TC-ux-learned-rules-05 a kit on the default loader gets them through the build, the proposal and the setup, which the creator's pinned loader never sees", async () => {
  const project = projectWithOrigin({ gitignore: '.claude/*\n' });
  const { repo } = project;

  passed(buildAt(repo, UI(), kit().url));
  const proposed = passed(proposeAt(repo, kit().url));
  assert.equal(JSON.parse(proposed.stdout.split('\n')[0]).form, 'clean');
  assert.deepEqual(uxAt(repo, BRANCH), ANSWERS);
  mergeBranch(project, BRANCH);
  passed(await runSetup(repo, namedSetup({ standIn: kit().url }).env));

  assert.deepEqual(uxAt(repo, 'creator/setup-kit'), ANSWERS);
});

test("TC-ux-learned-rules-05 the project's own autopilot.config.json stays, and the pull request lists the three", () => {
  const own = '{ "repository": "someone/else" }\n';
  const { repo } = projectWithOrigin({ gitignore: '.claude/*\n' });
  commitFiles(repo, { [CONFIG]: own }, 'Set the autopilot up');

  passed(buildAt(repo, UI(), kit().url));
  const { pulls } = passed(proposeAt(repo, kit().url));

  assert.equal(shown(repo, BRANCH, CONFIG).toString('utf8'), own);
  assert.deepEqual(linesUnder(pulls[0].body, NEEDED), ['- `ux.folders`: `["web/"]`', '- `ux.profile`: `"docs/ux/profile.md"`', '- `ux.rules`: `"docs/ux/rules.md"`']);
});

test("the form check of an edit's proposal runs without the fields the creator's pinned loader does not know, and is clean", () => {
  const { repo } = teamOn(kit(), UI());
  const spec = UI();

  passed(buildAt(repo, { ...spec, ux: { ...spec.ux, scenarios: [UX.scenarios[0], UX.scenarios[1], 'The organiser invites a member'] } }, kit().url));
  const proposed = passed(proposeAt(repo, kit().url));

  assert.equal(JSON.parse(proposed.stdout.split('\n')[0]).form, 'clean');
  assert.deepEqual(uxAt(repo, EDIT_BRANCH), ANSWERS);
});

const LOADER_FILE = 'scripts/autopilot/config/load.mjs';
const LOCKED = { source: 'https://example.com/loop.git', tag: 'v1' };

/** The fields for the UX answers left of a kit on the default loader in a project that holds a kit whose loader is `text`. */
function leftWith(text) {
  const config = { files: [readItem(LOADER_FILE)], commands: [], words: {} };
  const lacks = Object.fromEntries(['start', 'update', 'worktrees', 'formCheck', 'commitHooks', 'board', 'roadmap', 'ownerQuestions', 'testers', 'review', 'journal', 'cloudChecks', 'longRuns'].map((key) => [key, 'lacks']));
  const tasks = { files: [readItem('tasks.md')], commands: [], words: {} };
  const uxRules = { skill: readItem('rules/SKILL.md'), parts: {}, platforms: {}, settings: LOADER_SETTINGS };
  const profile = { source: LOCKED.source, pin: { tag: 'v2' }, install: { way: 'copy', files: [], seeds: [], outside: [] }, capabilities: { ...lacks, tasks, config, uxRules }, beyond: [], state: [] };
  return asInstalled(profile, projectHolding(LOCKED, { [LOADER_FILE]: text })).capabilities.uxRules.settings;
}

test('a kit in the project whose loader does not know the field yet is not given it, since it would refuse the whole file', () => {
  assert.deepEqual(leftWith("const TOP = ['roles'];\n"), {});
  assert.deepEqual(leftWith("const TOP = ['roles', 'ux'];\n"), LOADER_SETTINGS);
});
