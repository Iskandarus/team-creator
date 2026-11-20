// The lines of the form rules: the limits of the form check and its exemptions.

import { close, listed, missing, same, spoken, without, wrong } from '../verdict.mjs';

const CONFIG = 'autopilot.config.json';
const LIMITS = ['maxCodePoint', 'maxFileLines', 'maxFilesPerFolder'];

function limits(reference, team) {
  const form = team.config.form ?? {};
  const checked = Boolean(team.config.checks?.form);
  const value = `${LIMITS.map((name) => `${name} ${form[name] ?? 'unset'}`).join(', ')}; form check: ${checked ? 'yes' : 'no'}`;
  if (!checked) return missing(value, 'no form check refuses task references');
  const looser = LIMITS.filter((name) => !(form[name] <= reference.form[name]));
  if (looser.length > 0) return wrong(value, `${spoken(looser)} looser than the reference`);
  const stricter = LIMITS.filter((name) => form[name] < reference.form[name]);
  return stricter.length > 0 ? close(value, `${spoken(stricter)} stricter`) : same(value);
}

function exemptions(reference, team) {
  const given = (team.config.form?.exemptions ?? []).map((exemption) => exemption.path ?? exemption.name);
  const value = listed(given);
  const absent = without(reference.form.exemptions, given);
  if (absent.length === 0) return same(value);
  if (absent.length === reference.form.exemptions.length) return missing(value, 'none of the exemptions');
  return close(value, `lacks ${spoken(absent)}`);
}

export const FORM_LINES = [
  { id: 'L26', line: 'Form limits', category: 'form', evidence: `${CONFIG} form, checks.form`, judge: limits },
  { id: 'L27', line: 'Form exemptions', category: 'form', evidence: `${CONFIG} form.exemptions`, judge: exemptions },
];
