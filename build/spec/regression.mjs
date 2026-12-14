// The regression the owner chose: its kinds, the rule each one writes into CLAUDE.md, and the reader of the spec field.

import { object, oneOf, refuse, text } from './fields.mjs';

export const RULES = {
  none: null,
  'full-then-partial': 'before the first release every feature is walked once; before each later release the features new since the last release, the features touched since then and the features related to those are walked.',
  'touched-before-merge': 'before each merge the features the change touches are walked.',
  'merge-only': 'the checks before a merge are the whole regression; nothing more is run before a release.',
  own: null,
};

export const KINDS = [...Object.keys(RULES)];

/** The catalogue task the guide has the creator add for the kinds whose runs walk a list of features. */
export const CATALOGUE_KINDS = ['full-then-partial', 'touched-before-merge'];

export function regression(value) {
  if (value === undefined) return undefined;
  object(value, 'regression', ['kind', 'rule'], ['kind']);
  const kind = oneOf(value.kind, 'regression.kind', KINDS);
  if (kind !== 'own' && value.rule !== undefined) refuse('regression.rule', 'is only for the kind own');
  if (kind !== 'own') return { kind };
  if (value.rule === undefined) refuse('regression.rule', 'is missing');
  const rule = text(value.rule, 'regression.rule').trim();
  if (/[\r\n]/.test(rule)) refuse('regression.rule', 'must be one line');
  return { kind, rule };
}

/** The bullet of the chosen kind for `## Testing discipline`, or null when the field is absent or the kind is none. */
export function regressionBullet(chosen) {
  if (chosen === undefined) return null;
  const rule = chosen.kind === 'own' ? chosen.rule : RULES[chosen.kind];
  return rule === null ? null : `**Regression:** ${rule}`;
}
