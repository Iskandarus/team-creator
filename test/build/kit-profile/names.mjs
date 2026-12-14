// What a team's documents name of each optional capability of its kit: the names to look for, the fallback said without it and the documents not written.

import { posix } from 'node:path';
import { CAPABILITIES, LACKS, itemsOf } from '../../../setup/kit-check/profile/capabilities.mjs';
import { shippedProfile } from '../../../setup/kit-check/profile/shipped.mjs';

const TEAM = 'docs/workflow/team.md';

/** By capability, for a spec `validSpec` read: `prose`, the names no item of the shipped profile gives; `fallback`, the file and its words, or null; `documents`, the paths. */
export const NAMES = {
  longRuns: {
    prose: () => ['relay'],
    fallback: null,
    documents: () => ['docs/workflow/autopilot/relay.md'],
  },
  testers: {
    prose: ({ testers }) => ['test-take', 'test-done', 'testers.md', 'QA folder', ...testers.flatMap(({ name, level }) => [name, level])],
    fallback: { path: TEAM, text: 'This project has no testers: the cases are proven by the tests the checks run.' },
    documents: ({ testers }) => ['docs/workflow/autopilot/testers.md', ...testers.map(({ name }) => `.claude/agents/${name}.md`)],
  },
  journal: {
    prose: () => ['journal', '/analyze-autopilot', 'escalation'],
    fallback: { path: TEAM, text: "The Lead writes an owner's lasting decision into `common.md` of the decisions folder itself." },
    documents: () => ['docs/workflow/autopilot/run-journal.md'],
  },
  ownerQuestions: {
    prose: ({ service }) => ['Telegram', 'bot', 'autopilot service', 'ops/service.md', service.urlVariable, service.tokenVariable, '/stop', '/stopnow'],
    fallback: { path: 'CLAUDE.md', text: '- **Questions reach the owner in the chat**, with the options and a recommendation; the work that needs the answer waits for it.' },
    documents: () => ['docs/ops/service.md'],
  },
};

const IN_A_SCRIPT = ['step', 'command'];

const nameOf = ({ kind, path, name }) => (IN_A_SCRIPT.includes(kind) ? `${posix.basename(path)} ${name}` : name);

/** The names the shipped profile gives for `key`: its words, its items and their paths, without what another capability `profile` has names too. */
export function derivedNames(key, profile) {
  const shipped = shippedProfile().capabilities;
  const kept = CAPABILITIES.filter((other) => other !== key && profile.capabilities[other] !== LACKS).flatMap((other) => itemsOf(shipped[other]));
  const own = itemsOf(shipped[key]);
  const named = own.filter(({ item, name }) => name !== undefined && !kept.some((other) => other.item === item)).map(nameOf);
  const paths = own.map(({ path }) => path).filter((path) => !kept.some((other) => other.path === path));
  return [...new Set([...Object.values(shipped[key].words), ...named, ...paths])];
}

/** Every name to look for of `key`, in a team of `spec` on the kit of `profile`. */
export const namesOf = (key, spec, profile) => [...new Set([...NAMES[key].prose(spec), ...derivedNames(key, profile)])];
