import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { PLAIN_ROOT, SPACED_ROOT, withoutMachinePaths } from './support.mjs';

const singleOf = (text) => text.replaceAll('\\\\', '\\');

/** One example of a doubled path: its cut, the same cut of its single-backslash form, and no drive or user name left. */
function testDoubled(id, examples) {
  for (const [text, root, home, cut] of examples) {
    test(`${id} ${text} with home ${home}`, () => {
      const form = withoutMachinePaths(text, root, home);

      assert.equal(form, cut);
      assert.equal(withoutMachinePaths(singleOf(text), root, home), form);
      assert.doesNotMatch(form, /[A-Za-z]:\\\\/);
      assert.doesNotMatch(form, /jdoe|jo|John|Smith/);
    });
  }
}

const OTHER_HOME = String.raw`C:\Users\iskan`;
const OUTSIDE_CUTS = [
  [String.raw`open "C:\\Users\\John Smith\\x"`, 'open "x"'],
  [String.raw`path: 'C:\\Users\\jdoe\\x'`, "path: 'x'"],
  [String.raw`open C:\\Users\\John Smith\\x`, 'open x'],
  [String.raw`open C:\\Users\\jdoe\\x.`, 'open x.'],
  [String.raw`open C:\\Users\\jdoe\\x, then`, 'open x, then'],
  [String.raw`open \\\\server\\share\\jdoe\\f.txt`, 'open f.txt'],
];

describe('TC-doubled-backslash-paths-01 a doubled path outside the home and every root is cut to its file name', () => {
  testDoubled('TC-doubled-backslash-paths-01', OUTSIDE_CUTS.map(([text, cut]) => [text, PLAIN_ROOT, OTHER_HOME, cut]));
});

const ROOT_CUTS = [
  [String.raw`open 'C:\\Users\\John Smith\\work\\csv tidy\\src\\a b\\x.go'`, "open 'src/a b/x.go'"],
  [String.raw`git -C C:\\Users\\John Smith\\work\\csv tidy rev-parse`, 'git -C . rev-parse'],
];

describe('TC-doubled-backslash-paths-02 a doubled path inside the root is cut to the path inside it', () => {
  for (const home of ['/home/nobody', String.raw`C:\Users\John Smith`]) testDoubled('TC-doubled-backslash-paths-02', ROOT_CUTS.map(([text, cut]) => [text, SPACED_ROOT, home, cut]));
  testDoubled('TC-doubled-backslash-paths-02', [[String.raw`open C:\\Users\\john\\proj\\src\\a.go`, String.raw`C:\Users\john\proj`, String.raw`C:\Users\jo`, 'open src/a.go']]);
});

const HOME_CUTS = [
  [String.raw`open 'C:\\Users\\John Smith'`, "open '~'"],
  [String.raw`open C:\\Users\\John Smith`, 'open ~'],
  [String.raw`open 'C:\\Users\\John Smith\\Desktop\\other.txt'`, "open 'other.txt'"],
  [String.raw`open C:\\Users\\John Smith\\x.`, 'open x.'],
];

describe('TC-doubled-backslash-paths-03 a doubled home is cut to ~ and a doubled path under a home to its file name', () => {
  for (const home of [String.raw`C:\Users\John Smith`, 'C:/Users/John Smith']) testDoubled('TC-doubled-backslash-paths-03', HOME_CUTS.map(([text, cut]) => [text, PLAIN_ROOT, home, cut]));
  testDoubled('TC-doubled-backslash-paths-03', [[String.raw`open 'C:\\Users\\John Smith\\Desktop\\other.txt'`, PLAIN_ROOT, OTHER_HOME, "open 'other.txt'"]]);
});

test('TC-doubled-backslash-paths-06 a relative path with doubled backslashes stays as it is, as its single-backslash form does', () => {
  for (const text of [String.raw`open src\\a\\b.go`, String.raw`open src\a\b.go`]) assert.equal(withoutMachinePaths(text, PLAIN_ROOT, '/home/nobody'), text);
});

const ATTACHED_UNC_CUTS = [
  [String.raw`at\\server\share\jdoe\f.txt`, 'atf.txt'],
  [String.raw`x-\\server\share\jdoe\f.txt`, 'x-f.txt'],
  [String.raw`...\\server\share\jdoe\f.txt`, '...f.txt'],
];

test('TC-doubled-backslash-paths-07 a single-backslash UNC path right after a name character or punctuation is cut to its file name', () => {
  for (const [text, cut] of ATTACHED_UNC_CUTS) assert.equal(withoutMachinePaths(text, PLAIN_ROOT, '/home/nobody'), cut);
  assert.equal(withoutMachinePaths(String.raw`open src\\a\\b.go`, PLAIN_ROOT, '/home/nobody'), String.raw`open src\\a\\b.go`);
});
