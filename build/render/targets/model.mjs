// What a team is before any target writes it: worked out once from its spec and handed to every target.

import { configOf } from '../config.mjs';
import { contextOf } from '../context.mjs';
import { kitOf } from '../kit/value.mjs';
import { rightsOf } from '../rights/model.mjs';
import { uiTasksOf } from '../ux/tasks.mjs';

/** How the first of `targets` that names models names the one of a role or a tester; the `model` the member gives itself, if any, when none of them does. */
export const modelNamer = (targets) => targets.find(({ modelFor }) => modelFor !== undefined)?.modelFor ?? (({ model }) => model);

/** The project, roles, testers, rights, rules, checks and UI tasks of a valid `spec` on the kit of `profile`, with the kit's configuration read as `config` and as written in `rawConfig`; `aside` is whether the project keeps its own rules, and `modelFor` names the model of a role in that configuration. */
export function modelOf(spec, { profile, aside, modelFor }) {
  const kit = kitOf(profile);
  const { raw: rawConfig, config } = configOf(spec, kit, { modelFor });
  const context = contextOf(spec, config, kit);
  const uiTasks = uiTasksOf(spec, kit, context.testers.map(({ name }) => name));
  return { ...context, config, rawConfig, rights: rightsOf(spec, kit), uiTasks, aside };
}
