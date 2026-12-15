// Sets and reads the values of a kit's own configuration file in its text, by the format a profile names for it.

import { jsonValues, setJson } from './json.mjs';
import { setToml, tomlValues } from './toml.mjs';

/** A text of a kit's configuration the creator cannot set values in; the message names the file and, for a key, the key. */
export class ConfigTextError extends Error {}

/** `text`, the configuration `name` in `format` (`json` or `toml`), with `pairs`, a list of `{key, value}`, set and its other values kept; stops with a ConfigTextError. */
export function setValues(text, format, pairs, name) {
  const unread = (key) => {
    throw new ConfigTextError(`the kit's configuration ${name} writes ${key} in a way the creator does not read`);
  };
  const notJson = () => {
    throw new ConfigTextError(`the kit's configuration ${name} is not valid JSON`);
  };
  return format === 'json' ? setJson(text, pairs, { notJson, unread }) : setToml(text, pairs, unread);
}

/** The values `text` in `format` holds at `keys`, each as `{value}` or `{unread: true}`, a key it does not hold left out; null for a JSON text that is not valid. */
export const valuesIn = (text, format, keys) => (format === 'json' ? jsonValues(text, keys) : tomlValues(text, keys));
