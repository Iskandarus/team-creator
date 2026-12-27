// The configuration file of a kit's own a team gets: its text from the owner's answers on the kit's starting text, the keys a project's own file holds otherwise, and the fields an edit would set.

import { isDeepStrictEqual } from 'node:util';
import { CONFIG_FILE } from '../../../../.kit/kit/scripts/autopilot/config/load.mjs';
import { LACKS } from '../../../../setup/kit-check/profile/capabilities.mjs';
import { SpecError } from '../../../spec/fields.mjs';
import { commandLine } from '../../context.mjs';
import { uxAnswers, uxValues } from '../../ux/settings.mjs';
import { ConfigTextError, setValues, valuesIn } from './values.mjs';

const atRoot = (folder) => ['.', './', ''].includes(folder);

/** The answers of `spec`, as `validSpec` gives it, with `config` as the pinned loader reads it, by the names a profile maps a key to; one the spec does not give is undefined. */
function answersOf(spec, config) {
  const atTop = config.checks.areas.filter(({ folder }) => atRoot(folder)).flatMap(({ checks }) => checks);
  return {
    'project.name': spec.project.name,
    'project.repository': spec.project.repository,
    'owner.language': spec.owner.language,
    'board.owner': spec.project.board.owner,
    'board.number': spec.project.board.number,
    'form.maxCodePoint': spec.form.maxCodePoint,
    'form.maxFileLines': spec.form.maxFileLines,
    'form.maxFilesPerFolder': spec.form.maxFilesPerFolder,
    'worktrees.folder': spec.worktrees?.folder,
    roles: spec.roles.map(({ name }) => name),
    checks: [...config.checks.always, ...atTop].map(({ run }) => commandLine(run)),
    ...uxAnswers(spec.ux),
  };
}

/** The keys of `file`, as a profile names it, with the value of the spec each takes, in the order of the profile; a key whose answer the spec does not give is left out. */
function pairsOf(file, spec, config) {
  const answers = answersOf(spec, config);
  return file.values.filter(({ answer }) => answers[answer] !== undefined).map(({ key, answer }) => ({ key, value: answers[answer] }));
}

/** The text of the configuration `file` of the kit for `spec`, from its starting text read by `seed` when the profile names one; one the creator cannot set its values in stops with a SpecError. */
export function kitConfigText(file, spec, config, seed) {
  const name = file.from ?? file.path;
  try {
    return setValues(file.from === undefined ? '' : seed(file.from), file.format, pairsOf(file, spec, config), name);
  } catch (error) {
    if (error instanceof ConfigTextError) throw new SpecError(`${error.message}, and nothing was written`);
    throw error;
  }
}

/** The keys of `file` whose value in `text` is not the one in the creator's text `after`, each as `{path, value}` with the creator's value or `{path, removed}` for one the creator leaves out, in the order of the profile; null when `text` is not valid JSON. */
export function kitFieldsToSet(file, text, after) {
  const keys = file.values.map(({ key }) => key);
  const wanted = valuesIn(after, file.format, keys);
  const held = valuesIn(text, file.format, keys);
  if (held === null) return null;
  return keys.flatMap((path) => {
    const [before, now] = [held.get(path), wanted.get(path)];
    if (now === undefined) return before === undefined ? [] : [{ path, removed: true }];
    return before !== undefined && !before.unread && isDeepStrictEqual(before.value, now.value) ? [] : [{ path, value: now.value }];
  });
}

/** The fields of `autopilot.config.json` that take the UX answers for the kit of `profile`, as `configFileOf` gives a file, or null when it declares none. */
export function uxConfigOf(profile) {
  const values = uxValues(profile);
  return values.length === 0 ? null : { path: CONFIG_FILE, format: 'json', values };
}

/** The configuration file of the kit's own that `profile` names, as `validProfile` reads it, with the fields of its UX rules after its own values, or null. */
export function configFileOf(profile) {
  const { config } = profile.capabilities;
  return config === LACKS || config.file === undefined ? null : { ...config.file, values: [...config.file.values, ...uxValues(profile)] };
}
