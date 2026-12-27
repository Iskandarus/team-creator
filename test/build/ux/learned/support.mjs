// The kits of the learned UX rules: `lantern` with a way to check the web and with a configuration that takes the UX answers, and the owner's kit as a stand-in whose loader takes them; and the lines a team says of a learned rule and of a platform.

import { PINNED_TAG, git, projectWithOrigin } from '../../../support.mjs';
import assert from 'node:assert/strict';
import { LOADER } from '../../../setup/kit-check/named-kit.mjs';
import { swap } from '../../../setup/kit-check/support.mjs';
import { copyOf } from '../../../setup/kit-version/support.mjs';
import { buildOn, mergedTeam, proposeOn } from '../../described-kit/support.mjs';
import { describedTree, pinnedTree, versionDescription, versionedKit } from '../../kit-version/support.mjs';
import { UI, lantern, uxRules } from '../agents/support.mjs';

export const LEARNED = 'Read `docs/ux/rules.md` too and keep to it: the UX rules this project has learned. Put a rule you find into your report in the form of that file; the Lead writes it there.';
export const WAYS = 'How each platform is checked is under `UI tasks` in `docs/workflow/team.md`: read it before the UX report.';
export const WRITER = 'A learned UX rule lives in `docs/ux/rules.md`, in the form that file gives. Whoever finds one puts it in its report, and only the Lead writes it there, on the branch of the task, so the owner accepts it with the merge.';
export const universal = (source) => `When a rule would hold in any project, the Lead also asks the owner whether to propose it to the kit, \`${source}\`, and proposes nothing before a yes.`;
export const kitWay = (platform, file) => `- \`${platform}\` is checked the kit's way: \`${file}\`.`;
export const ownWay = (platform) => `- \`${platform}\`: the kit declares no way to check it. The project's way is in \`docs/ux/platforms/${platform}.md\`; while that file holds none, the Lead has an agent that can run the product find one and try it, and writes it there. Until then a rule that needs \`${platform}\` is \`not checked\`, with that reason.`;
export const stub = (platform) => `No way to check \`${platform}\` is written down yet: a rule that needs it is \`not checked\`, with that reason.`;
export const gap = (names) => `- The kit declares no way to check ${names}: the team finds a way and keeps it in \`docs/ux/platforms/\`.`;
export const KIT_FIRST = 'Where the instructions of the installed kit give a form or a file of their own for a learned rule or a way to check a platform, those go first; the Lead still writes it.';
export const KEPT_WORDS = "It is the project's file: an edit of the team keeps your text.";

export const RULES = 'docs/ux/rules.md';
export const WEB = 'docs/ux/platforms/web.md';
export const ANDROID = 'docs/ux/platforms/android.md';
export const WEB_WAY = '.claude/skills/screen-care/platforms/web.md';
export const NEEDED = 'Settings the kit needs';

const PLATFORMS = { web: 'skills/screen-care/platforms/web.md' };
const SETTINGS = { folders: 'screens.folders', profile: 'screens.about', rules: 'screens.learned' };

/** `lantern` whose rules also say how the web is checked. */
export const lanternPlus = () => lantern({ uxRules: { ...uxRules(), platforms: { ...PLATFORMS } } });

/** `lantern` with that way and a configuration of its own in `format`, whose fields of `screens` take the UX answers; `changes` over its capabilities. */
export const lanternSet = (changes = {}, format = 'json') => lantern({
  config: { files: ['skills/lantern/run.sh'], file: { path: `lantern/config.${format}`, format, values: [{ key: 'name', answer: 'project.name' }] } },
  uxRules: { ...uxRules(), platforms: { ...PLATFORMS }, settings: { ...SETTINGS } },
  ...changes,
});

const LOADER_RULES = '.claude/skills/screen-care/SKILL.md';
const LOADER_FIELDS = "const TOP = ['repository', ";

export const LOADER_SETTINGS = { folders: 'ux.folders', profile: 'ux.profile', rules: 'ux.rules' };

/** Makes the loader of a kit tree take the field `ux`. */
const takesUx = (tree) => tree.edit(LOADER, (text) => swap(text, LOADER_FIELDS, `${LOADER_FIELDS}'ux', `));

/** The tree of a version of the owner's kit whose description gives `settings` for the UX answers and whose loader takes `ux`, which ships its skill and the texts of `ships` by their paths. */
const loaderTree = (settings, ships) => (tree) => {
  describedTree(versionDescription((own) => {
    own.capabilities.uxRules = { skill: LOADER_RULES, settings };
  }))(tree);
  takesUx(tree);
  const texts = { [LOADER_RULES]: '---\nname: screen-care\n---\n\nHow a screen treats people.\n', ...ships };
  for (const [path, text] of Object.entries(texts)) tree.write(`kit/${path}`, text);
  tree.editManifest((manifest) => ({ ...manifest, files: [...manifest.files, ...Object.keys(texts)] }));
};

/** `loader-kit`: the stand-in of the owner's kit with the pinned tag and that version as v15. */
export const loaderKit = ({ settings = LOADER_SETTINGS, ships = {} } = {}) => versionedKit({ [PINNED_TAG]: pinnedTree, v15: loaderTree(settings, ships) });

/** A step that passed, with its output on a failure. */
export function passed(run) {
  assert.equal(run.status, 0, `${run.stdout}${run.stderr}`);
  return run;
}

let merged;

/** A copy of a project whose main holds the team of UI on `lantern`, built once. */
export function uiTeam() {
  merged ??= mergedTeam(UI(lantern()), projectWithOrigin());
  return copyOf(merged);
}

/** The edit of the team in `repo` by `spec`, built and proposed: what the build answered and the description of the pull request. */
export function edited(repo, spec) {
  const { stdout } = passed(buildOn(repo, spec));
  const { pulls } = passed(proposeOn(repo));
  return { answer: JSON.parse(stdout), body: pulls[0].body };
}

/** The paths under docs/ux/ at `ref` of `repo`. */
export const uxPathsAt = (repo, ref) => git(['ls-tree', '-r', '--name-only', ref, '--', 'docs/ux'], repo).split('\n').filter(Boolean).sort();
