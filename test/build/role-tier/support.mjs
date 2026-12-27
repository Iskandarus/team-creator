// The go-cli spec with the strength of its members changed, the stand-ins of a kit whose loader reads the tier of a role, and what a build wrote of it.

import { git, specOf } from '../../support.mjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { TEAM_RECORD } from '../../edit/support.mjs';
import { swap } from '../../setup/kit-check/support.mjs';
import { rawWithTester } from '../agents/support.mjs';
import { PINNED_TAG, describedTree, pinnedTree, versionDescription, versionedKit } from '../kit-version/support.mjs';

export { TEAM_RECORD };
export const CONFIG = 'autopilot.config.json';
export const WORKFLOW = 'docs/workflow/autopilot.md';
export const RULES = 'scripts/autopilot/config/rules.mjs';
export const ROLE_TIER = `${RULES}: command tier`;

const KEYS = "ROLE_KEYS = ['model', 'review']";
const REVIEW = '  review: oneOf(role.review';
const TIER = "  tier: oneOf(role.tier, `${field}.tier`, ['light', 'main', 'strong'], undefined),\n";

/** `members` of a spec with `changes` over each by its name, a field given as undefined taken out. */
const changed = (members, changes) => JSON.parse(JSON.stringify(Object.fromEntries(Object.entries(members).map(([name, member]) => [name, { ...member, ...changes[name] }]))));

/** The go-cli spec with `changes` over its roles, by the name of the role. */
export const goCli = (changes = {}) => {
  const spec = specOf('go-cli');
  return { ...spec, roles: changed(spec.roles, changes) };
};

/** The go-cli spec with the tester `qa-desktop` and `changes` over its roles and its tester, by their names. */
export const full = (changes = {}) => {
  const spec = rawWithTester();
  return { ...spec, roles: changed(spec.roles, changes), testers: changed(spec.testers, changes) };
};

/** Makes the loader of a kit tree read the tier of a role. */
export const readsTier = (tree) => tree.edit(`kit/${RULES}`, (text) => swap(swap(text, KEYS, "ROLE_KEYS = ['model', 'review', 'tier']"), REVIEW, `${TIER}${REVIEW}`));

/** The description of a version whose `roleTier` is `item`, none for undefined. */
export const describing = (item) => versionDescription((own) => {
  if (item !== undefined) own.capabilities.config = { ...own.capabilities.config, roleTier: item };
});

/** The tree of a version whose loader reads the tier, unless `reads` is false, and whose description names `item` for it. */
export const tierTree = (item, { reads = true } = {}) => (tree) => {
  describedTree(describing(item))(tree);
  if (reads) readsTier(tree);
};

/** The stand-in with the pinned tag, v15 as `tierTree` makes it and `more` tags. */
export const kitNaming = (item = ROLE_TIER, options = {}, more = {}) => versionedKit({ [PINNED_TAG]: pinnedTree, v15: tierTree(item, options), ...more });

let made;

/** The stand-in whose v15 reads the tier and names the field, made once. */
export const knows = () => (made ??= kitNaming());

export const paragraph = (roles) => `An author starts on the model of its role's tier: ${roles}. A task or a security path may raise it, never lower it.`;

/** `text` of the workflow document without the paragraph `line` that stands right after the table of the models. */
export const withoutParagraph = (text, line) => swap(text, `|\n\n${line}\n\nWhy:`, '|\n\nWhy:');

export const textIn = (repo, path) => readFileSync(join(repo, path), 'utf8');
export const configIn = (repo) => JSON.parse(textIn(repo, CONFIG));
export const configAt = (repo, ref) => JSON.parse(git(['show', `${ref}:${CONFIG}`], repo));
export const modelOf = (text) => /^model: (\w+)$/m.exec(text)[1];
export const agentModel = (repo, name) => modelOf(textIn(repo, `.claude/agents/${name}.md`));
