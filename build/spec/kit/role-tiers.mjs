// The tier of a role in autopilot.config.json: written in place of its model for a kit whose loader reads one, and taken out for the creator's pinned loader, which does not know the field.

import { withoutFields } from './other-settings.mjs';

/** The configuration `raw` with the tier in place of the model of each of `roles`, as the spec reader gives them, whose spec names one. */
export function withTiers(raw, roles) {
  const written = roles.map(({ name, tier, tierGiven }) => {
    const { folders, description, model, review } = raw.roles[name];
    return [name, { folders, description, ...(tierGiven ? { tier } : { model }), review }];
  });
  return { ...raw, roles: Object.fromEntries(written) };
}

/** `config` without the tier of any role; the same object when it holds none. */
export const withoutTiers = (config) => withoutFields(config, Object.keys(config.roles ?? {}).map((name) => `roles.${name}.tier`));
