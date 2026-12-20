// The agent files of the teams these tests render: the two go-cli specs, the teams of every model spec and recorded run, and the parts of an agent file.

import { CLONE, sectionOf, specOf } from '../../support.mjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { teamFiles } from '../../../build/render/files.mjs';
import { validSpec } from '../../../build/spec/validate.mjs';
import { SPECS } from '../kit-profile/default-team.mjs';
import { RAW_VARIANTS } from '../kit-profile/support.mjs';

const AGENTS = '.claude/agents/';

/** The go-cli spec with the tester `qa-desktop`, as the owner's answers give it. */
export const rawWithTester = () => ({ ...specOf('go-cli'), testers: RAW_VARIANTS.bot.testers });

export const goCli = () => validSpec(specOf('go-cli'));
export const withTester = () => validSpec(rawWithTester());

/** The files of the team of every model spec and recorded run, each as `{path, spec, team}`. */
export const defaultTeams = () => specsRead().map(({ path, spec }) => ({ path, spec, team: teamFiles(spec, { aside: true }) }));

/** Every model spec and recorded run as `validSpec` reads it, each as `{path, spec}`. */
export const specsRead = () => SPECS.map((path) => ({ path, spec: validSpec(JSON.parse(readFileSync(join(CLONE, path), 'utf8'))) }));

export const pathOf = (name) => `${AGENTS}${name}.md`;
export const isAgent = (path) => path.startsWith(AGENTS);

/** The agent files of `team` by the name of the agent. */
export const agentsOf = (team) => new Map([...team].filter(([path]) => isAgent(path)).map(([path, text]) => [path.slice(AGENTS.length, -'.md'.length), text]));

/** The lines between the first two `---` of `text`. */
export const frontMatterOf = (text) => text.split('\n').slice(1, text.split('\n').indexOf('---', 1));

export const timesIn = (text, part) => text.split(part).length - 1;

/** The last line of the section `heading` of `text`. */
export const lastLineOf = (text, heading) => sectionOf(text, heading).trimEnd().split('\n').at(-1);

/** The headings of level 2 of `text`, in their order. */
export const headingsOf = (text) => [...text.matchAll(/^## (.+)$/gm)].map(([, heading]) => heading);
