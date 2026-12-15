// Sets and reads the values of dotted keys in a JSON text, keeping its other values and their order; the text is written with two spaces and a final line break.

const plainObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

const put = (object, key, value) => Object.defineProperty(object, key, { value, enumerable: true, writable: true, configurable: true });

/** The object `text` holds, `{}` for no text, or null when it is not valid JSON. */
function parsed(text) {
  if (text.trim() === '') return {};
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** The value at `parts` of `root` as `{value}`, `{unread: true}` when a part on its way is not an object, or null when it is not there. */
function valueAt(root, parts) {
  let value = root;
  for (const part of parts) {
    if (!plainObject(value)) return { unread: true };
    if (!Object.hasOwn(value, part)) return null;
    value = value[part];
  }
  return { value };
}

/** The values `text` holds at `keys`, each as `{value}` or `{unread: true}`, a key it does not hold left out; null when the text is not valid JSON. */
export function jsonValues(text, keys) {
  const root = parsed(text);
  if (root === null) return null;
  return new Map(keys.map((key) => [key, valueAt(root, key.split('.'))]).filter(([, found]) => found !== null));
}

/** `text` with `pairs`, a list of `{key, value}`, set; stops by calling `notJson()` for a text that is not valid JSON, and `unread(key)` for a key with something other than an object on its way. */
export function setJson(text, pairs, { notJson, unread }) {
  const root = parsed(text);
  if (root === null) notJson();
  for (const { key, value } of pairs) {
    const parts = key.split('.');
    let object = root;
    for (const part of parts.slice(0, -1)) {
      if (!plainObject(object)) unread(key);
      if (!Object.hasOwn(object, part)) put(object, part, {});
      object = object[part];
    }
    if (!plainObject(object)) unread(key);
    put(object, parts[parts.length - 1], value);
  }
  return `${JSON.stringify(root, null, 2)}\n`;
}
