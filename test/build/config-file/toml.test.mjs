import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ConfigTextError, setValues, valuesIn } from '../../../build/render/kit/config/values.mjs';

const set = (text, pairs) => setValues(text, 'toml', pairs, 'kit.toml');

const unread = (key) => new ConfigTextError(`the kit's configuration kit.toml writes ${key} in a way the creator does not read`);

test('a top-level key a text of tables alone lacks goes before its first table, a key of an empty table after its header', () => {
  const text = '# the kit\n\n[limits]\n\n[verify]\n# the checks\n';

  assert.equal(set(text, [{ key: 'name', value: 'a "b" \\ c' }, { key: 'limits.lines', value: 300 }]), '# the kit\n\nname = "a \\"b\\" \\\\ c"\n\n[limits]\nlines = 300\n\n[verify]\n# the checks\n');
});

test('a value of a shape the creator does not read stops only the key it touches', () => {
  const text = "[limits]\nratio = 1.5\nlines = 200 # most\nowner = 'me'\n";

  assert.equal(set(text, [{ key: 'limits.lines', value: 350 }]), "[limits]\nratio = 1.5\nlines = 350 # most\nowner = 'me'\n");
  assert.deepEqual([...valuesIn(text, 'toml', ['limits.ratio', 'limits.owner', 'limits.files'])], [['limits.ratio', { unread: true }], ['limits.owner', { value: 'me' }]]);
});

const STOPS = [
  ['a table made by a dotted key', 'limits.files = 20\n', 'limits.lines'],
  ['an array of tables', '[[limits]]\nlines = 200\n', 'limits.lines'],
  ['a table where a value goes', '[limits.lines]\nmost = 200\n', 'limits.lines'],
  ['a value where a table goes', 'limits = 200\n', 'limits.lines'],
  ['a quoted name', '["limits"]\nlines = 200\n', 'limits.lines'],
  ['a string over several lines', 'name = """\nmy\nproject"""\n', 'name'],
];

for (const [name, text, key] of STOPS) {
  test(`a key written as ${name} stops the writing with the key`, () => {
    assert.throws(() => set(text, [{ key, value: 1 }]), unread(key));
  });
}

test('the lines after a list over several lines are not read as keys', () => {
  const text = 'paths = [\n  "a",\n  "b = c",\n]\nname = "x"\n';

  assert.equal(set(text, [{ key: 'name', value: 'y' }, { key: 'b', value: 2 }]), 'paths = [\n  "a",\n  "b = c",\n]\nname = "y"\nb = 2\n');
});
