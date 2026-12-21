// The owner's kit as one stand-in with several versions, each a tag of its own, the description a version carries, and the build and the propose steps run with the owner's kit sent to that stand-in.

import { PINNED_TAG, git, runBuild, runPropose, tempFolder } from '../../support.mjs';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { RELAY, SKILL, namedKitEnvironment } from '../../setup/kit-check/named-kit.mjs';
import { kitWork, markModules, swap } from '../../setup/kit-check/support.mjs';
import { DESCRIPTION, description, withHostStep, withPace } from '../../setup/kit-description/support.mjs';
import { shippedProfile } from '../../setup/kit-profile/support.mjs';
import { setupEnvironment } from '../../setup/support.mjs';

export { PINNED_TAG };
export const OWNERS_KIT = 'https://github.com/Iskandarus/autopilot-kit.git';
export const HOOK = '.claude/hooks/kit.mjs';
export const NOTE_IDEA = 'node scripts/autopilot/skill.mjs note-idea';
export const HOSTED_LINE = '- Hosted sessions: For a program that hosts the sessions, never for an agent. Command: `node scripts/autopilot/skill.mjs host-session <session id>`.';

const STEPS = 'export const steps = {\n';

/** Gives the skill of a kit tree the step `name`. */
export const withStep = (name) => (tree) => tree.edit(SKILL, (text) => swap(text, STEPS, `${STEPS}  '${name}': async () => ({ ok: true }),\n`));

/** Ships a hook under .claude/hooks/ by the manifest of a kit tree. */
export function withHook(tree) {
  tree.write(`kit/${HOOK}`, 'export const hook = true;\n');
  tree.editManifest((manifest) => ({ ...manifest, files: [...manifest.files, '.claude/hooks/'] }));
}

export const LIFTED_BANS = {
  field: 'liftedBans',
  kind: 'oneOf',
  default: [],
  held: ['scripts/autopilot/config/load.mjs: command liftedBans'],
  question: 'May the sessions nobody watches reach the whole GitHub API?',
  choices: [{ value: [], leads: 'No: the sessions keep to the commands the team needs.' }, { value: ['gh api'], leads: 'Yes: the sessions may call any GitHub API.' }],
};

/** The description of a version with the hosted sessions, the step note-idea under the journal and the setting liftedBans; `changes` over it. */
export function versionDescription(changes = () => {}) {
  return description((own) => {
    const { journal } = own.capabilities;
    own.capabilities.journal = { ...journal, commands: [...journal.commands, { run: NOTE_IDEA, held: 'scripts/autopilot/skill.mjs: step note-idea' }] };
    own.settings.push({ ...LIFTED_BANS });
    changes(own);
  });
}

/** The tree of a version that carries `carried`, an object or a text, with the hosted sessions, note-idea, the setting pace and a hook, and without the relay unless `relay`. */
export const describedTree = (carried, { relay = false } = {}) => (tree) => {
  if (!relay) tree.remove(RELAY);
  [withHostStep, withPace, withStep('note-idea'), withHook].forEach((part) => part(tree));
  tree.write(DESCRIPTION, typeof carried === 'string' ? carried : JSON.stringify(carried, null, 2));
};

/** The tree of a version that has the relay again and names it in its description. */
export const relayTree = () => describedTree(versionDescription((own) => {
  own.capabilities.longRuns = shippedProfile().capabilities.longRuns;
}), { relay: true });

/** The tree of the pinned files, unchanged. */
export const pinnedTree = () => {};

/** One bare source whose tags are the keys of `versions`, each the fake kit its tree change makes, the modules under kit/scripts/ of the tags in `marked` marked: `{bare, url, commits, ran}`. */
export function versionedKit(versions, { marked = [] } = {}) {
  const marker = join(tempFolder('kit-version-marker-'), 'marker');
  const bare = join(tempFolder('kit-version-source-'), 'kit.git');
  git(['init', '-q', '--bare', '-b', 'main', bare], tempFolder('kit-version-init-'));
  const commits = {};
  for (const [tag, change] of Object.entries(versions)) {
    const work = kitWork({ change: (tree) => {
      change(tree);
      if (marked.includes(tag)) markModules(tree, 'kit/scripts/', marker);
    } });
    git(['fetch', '-q', work, `+main:refs/heads/${tag}`], bare);
    git(['tag', tag, `refs/heads/${tag}`], bare);
    git(['update-ref', '-d', `refs/heads/${tag}`], bare);
    commits[tag] = git(['rev-parse', `${tag}^{commit}`], bare);
  }
  return { bare, url: pathToFileURL(bare).href, commits, ran: () => existsSync(marker) };
}

/** Adds the tag `tag` to the source `kit`, the fake kit its tree change makes. */
export function addVersion(kit, tag, change) {
  const work = kitWork({ change });
  git(['fetch', '-q', work, `+main:refs/tags/${tag}`], kit.bare);
  kit.commits[tag] = git(['rev-parse', `${tag}^{commit}`], kit.bare);
}

/** A step run with the stand-in gh and the owner's kit sent to `standIn`: what it printed, what it left in its temp folder and the pull requests gh was asked to open. */
function runStep(step, given, repo, standIn) {
  const fake = setupEnvironment();
  const { env, temp } = namedKitEnvironment(fake.env, { standIn });
  const { status, stdout, stderr } = step(given, repo, env);
  return { status, stdout, stderr, left: readdirSync(temp), pulls: fake.model().pulls ?? [] };
}

export const buildAt = (repo, spec, standIn) => runStep(runBuild, spec, repo, standIn);

export const proposeAt = (repo, standIn) => runStep((_, root, env) => runPropose(root, env), null, repo, standIn);
