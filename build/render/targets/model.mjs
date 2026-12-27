// What a team is before any target writes it: worked out once from its spec and handed to every target.

import { configOf } from '../config.mjs';
import { contextOf } from '../context.mjs';
import { kitOf } from '../kit/value.mjs';
import { rightsOf } from '../rights/model.mjs';

/** The project, roles, testers, rights, rules and checks of a valid `spec` on the kit of `profile`, with the kit's configuration read as `config` and as written in `rawConfig`; `aside` is whether the project keeps its own rules. */
export function modelOf(spec, { profile, aside }) {
  const kit = kitOf(profile);
  const { raw: rawConfig, config } = configOf(spec, kit);
  return { ...contextOf(spec, config, kit), config, rawConfig, rights: rightsOf(spec, kit), aside };
}
