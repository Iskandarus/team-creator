// The full spec with the rights the cases change, and the settings of a team as text.

import { teamFiles } from '../../../build/render/files.mjs';
import { validSpec } from '../../../build/spec/validate.mjs';
import { RAW_VARIANTS } from '../kit-profile/support.mjs';

export const SETTINGS = '.claude/settings.json';
export const READING = ['Read', 'Grep', 'Glob'];
export const AUTHORS_TOOLS = [...READING, 'Edit', 'Write', 'Bash'];

/** `spec` with `tools` over those of its roles, by the name of the role. */
export const withTools = (spec, tools) => ({ ...spec, roles: Object.fromEntries(Object.entries(spec.roles).map(([name, role]) => [name, tools[name] === undefined ? role : { ...role, tools: tools[name] }])) });

/** The full spec, as the owner's answers give it, with one secret file and `tools` over those of its roles. */
export const secretSpec = (tools = {}) => ({ ...withTools(RAW_VARIANTS.bot, tools), secretFiles: ['.env'] });

export const settingsText = (raw) => teamFiles(validSpec(raw)).get(SETTINGS);

/** The agents of the model a target is handed for `raw`, each with its rights. */
export function probed(raw) {
  let given;
  const probe = { name: 'probe', files: (model) => { given = model; return { agents: new Map(), rules: new Map() }; } };
  teamFiles(validSpec(raw), { targets: [probe] });
  return given.rights;
}

export const VAULT_FILE = 'vault/team.md';

const ENFORCED = Object.fromEntries(['write', 'change', 'run', 'merge', 'push-main', 'force-push', 'read-secret'].map((right) => [right, 'enforced']));

/** The target `vault`, which enforces every right but as `answers` says and must enforce the merge and the secret files. */
export const vault = (answers = {}) => ({
  name: 'vault',
  files: () => ({ agents: new Map([[VAULT_FILE, 'the team\n']]), rules: new Map() }),
  owns: (path) => path === VAULT_FILE,
  phrases: ['the vault'],
  sections: () => [],
  rights: { must: ['merge', 'read-secret'], answers: () => ({ ...ENFORCED, ...answers }) },
});
