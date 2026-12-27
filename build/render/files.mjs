// Every file of a rendered team, as a map from its path in the project to its text.

import { CONFIG_FILE } from '../../.kit/kit/scripts/autopilot/config/load.mjs';
import { mcpOf } from '../../.kit/kit/scripts/autopilot/kit/seed/mcp.mjs';
import { shippedProfile } from '../../setup/kit-check/profile/shipped.mjs';
import { configFileOf, kitConfigText } from './kit/config/file.mjs';
import { KIT_SEEDS, TEST_CASES, pinnedSeed, seededFiles } from './kit/seeds.mjs';
import { DEFAULT_TARGETS } from './targets/default.mjs';
import { refuseUnheld } from './rights/held.mjs';
import { modelOf } from './targets/model.mjs';
import { renderFile } from './template.mjs';

export { LANGUAGE_ASIDE } from './targets/claude-code.mjs';

const DOCS = {
  'docs/workflow/team.md': 'workflow/team.md',
  'docs/workflow/autopilot.md': 'workflow/autopilot.md',
  'docs/workflow/autopilot/testers.md': 'workflow/autopilot/testers.md',
  'docs/workflow/autopilot/run-journal.md': 'workflow/autopilot/run-journal.md',
  'docs/workflow/autopilot/relay.md': 'workflow/autopilot/relay.md',
  'docs/workflow/autopilot/failure-block.md': 'workflow/autopilot/failure-block.md',
  'docs/ops/service.md': 'ops/service.md',
};

/** The UX profile of a project with a UI. */
export const UX_PROFILE = 'docs/ux/profile.md';

const uxFile = ({ scenarios, ...ux }) => renderFile('ux-profile.md', { ...ux, scenarios: scenarios.map((text, index) => ({ number: index + 1, text })) });

const json = (value) => `${JSON.stringify(value, null, 2)}\n`;

const SERVER = '.mcp.json';
const SHARED = [SERVER, CONFIG_FILE, TEST_CASES, UX_PROFILE, ...Object.keys(DOCS), ...KIT_SEEDS];

/** Whether `path` is where a team built for `targets` keeps one of its files, whatever its spec: a file of a target, a workflow doc, a template or the configuration. */
export const isTeamPath = (path, { targets = DEFAULT_TARGETS } = {}) => SHARED.includes(path) || targets.some(({ owns }) => owns(path));

/** The files every target shares, after those of the targets. */
function sharedFiles(spec, model, { seed, profile }) {
  const { kit, config, rawConfig } = model;
  const files = new Map(Object.entries(DOCS).filter(([path]) => !kit.unwritten.includes(path)).map(([path, template]) => [path, renderFile(template, model)]));
  if (spec.ux) files.set(UX_PROFILE, uxFile(spec.ux));
  for (const [path, text] of seededFiles(model, seed)) files.set(path, text);
  if (kit.own.config) files.set(CONFIG_FILE, json(rawConfig));
  const kitConfig = configFileOf(profile);
  if (kitConfig !== null) files.set(kitConfig.path, kitConfigText(kitConfig, spec, config, seed));
  return files;
}

/** The team's files for `targets`, the seeds and the starting text of the kit's own configuration read by `seed`; with `aside` the language rules and the rule on kit files go to a file beside the rules too, for a project that keeps its own; `profile`, as `validProfile` gives it, is the kit every file is written for. */
export function teamFiles(spec, { aside = false, seed = pinnedSeed, profile = shippedProfile(), targets = DEFAULT_TARGETS } = {}) {
  const model = modelOf(spec, { profile, aside });
  refuseUnheld(targets, model.rights);
  const written = targets.map(({ files }) => files(model));
  return new Map([
    ...written.flatMap(({ agents }) => [...agents]),
    ...(model.kit.roadmapServer ? [[SERVER, json(mcpOf(model.config))]] : []),
    ...written.flatMap(({ rules }) => [...rules]),
    ...sharedFiles(spec, model, { seed, profile }),
  ]);
}
