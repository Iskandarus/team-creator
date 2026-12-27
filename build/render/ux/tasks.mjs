// What the agents of a team with a UI are told of a UI task: who reads which part of the UX rules of the kit, and who writes the UX report by what.

import { uiAuthors } from '../../spec/project/ux.mjs';
import { codeSpan, codes, spoken } from '../context.mjs';

const SCENARIOS = 'the 3 main scenarios of `docs/ux/profile.md` on each platform';

/** The UI tasks of a valid `spec` on the kit value `kit` with the names of the `testers` of the team, null for a project without a UI: `agents` maps each agent that takes part to its `skill`, the file of the kit's UX rules, and its own `part` of them, each null when there is none, and whether it `reports`. */
export function uiTasksOf(spec, kit, testers) {
  if (!spec.ux) return null;
  const rules = kit.uxRules;
  const byReviewer = testers.length === 0;
  const agent = (name, part, reports = false) => [name, { skill: rules?.skill ?? null, part: rules?.parts[part] ?? null, reports }];
  const agents = new Map([
    agent('test-designer', 'cases'),
    ...uiAuthors(spec).map((name) => agent(name, 'code')),
    agent('reviewer', 'review', byReviewer),
    ...testers.map((name) => agent(name, 'test', true)),
  ]);
  return {
    agents,
    agentsLine: spoken(codes([...agents.keys()])),
    foldersLine: spoken((spec.ux.folders ?? []).map(codeSpan), 'or'),
    byReviewer,
    skill: rules?.skill ?? null,
    reportedOn: rules === null ? SCENARIOS : `the UX rules of \`${rules.skill}\` and ${SCENARIOS}`,
  };
}
