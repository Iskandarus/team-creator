import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { withoutMachinePaths } from '../../build/form/reason.mjs';

const SPACED_ROOT = String.raw`C:\Users\John Smith\work\csv tidy`;
const CUTS = [
  [String.raw`Command failed: git -C c:/Users/John Smith/work/csv tidy rev-parse`, 'Command failed: git -C . rev-parse'],
  [String.raw`open 'C:\Users\John Smith\work\csv tidy\src\a b\x.go'`, "open 'src/a b/x.go'"],
  [String.raw`open 'C:\Users\John Smith\Desktop\other.txt'`, "open 'other.txt'"],
  [String.raw`load file:///C:/Users/John%20Smith/notes/y.mjs:3`, 'load y.mjs:3'],
  [String.raw`at /home/john/kit/x.mjs:3:4 (\\server\share\john\f.txt)`, 'at x.mjs:3:4 (f.txt)'],
  ['see https://github.com/example/csvtidy and node:fs:735', 'see https://github.com/example/csvtidy and node:fs:735'],
];

test('a root with spaces, a path outside every root and a text with no path are cut as the reason needs', () => {
  for (const [text, cut] of CUTS) assert.equal(withoutMachinePaths(text, SPACED_ROOT), cut);
});

const SPACED_HOMES = [String.raw`C:\Users\John Smith`, 'C:/Users/John Smith', '/home/John Smith'];

describe('TC-form-check-crash-reason-07 a home folder whose name holds a space is cut to ~', () => {
  for (const home of SPACED_HOMES) {
    test(`TC-form-check-crash-reason-07 ${home}`, () => {
      for (const [text, cut] of [[`open '${home}'`, "open '~'"], [`open ${home}`, 'open ~']]) {
        const form = withoutMachinePaths(text, SPACED_ROOT, home);

        assert.equal(form, cut);
        assert.doesNotMatch(form, /John|Smith/);
      }
    });
  }
});

const PUNCTUATION_CUTS = [
  [String.raw`open C:\Users\someone.`, String.raw`C:\Users\someone`, 'open ~.'],
  [String.raw`open C:\Users\someone,x`, String.raw`C:\Users\someone`, 'open ~,x'],
  ['open C:/Users/John Smith.', String.raw`C:\Users\John Smith`, 'open ~.'],
  ['open C:/Users/John Smith,x', String.raw`C:\Users\John Smith`, 'open ~,x'],
  [`open ${SPACED_ROOT}.`, '/home/someone', 'open ..'],
  [`open ${SPACED_ROOT}\\src\\x.go, then`, '/home/someone', 'open src/x.go, then'],
];

test('TC-form-check-crash-reason-08 sentence punctuation after a home or root path stays and the path is cut as without it', () => {
  for (const [text, home, cut] of PUNCTUATION_CUTS) assert.equal(withoutMachinePaths(text, SPACED_ROOT, home), cut);
});

test('TC-form-check-crash-reason-09 a file URL with a host leaves no drive path', () => {
  for (const host of ['localhost', 'server']) {
    const form = withoutMachinePaths(`load file://${host}/C:/Users/someone/x.mjs:3`, SPACED_ROOT, '/home/nobody');

    assert.equal(form, 'load x.mjs:3');
    assert.doesNotMatch(form, /[A-Za-z]:[\\/]|someone/);
  }
});

const UNUSUAL_CUTS = [
  ['//server/share/someone/f.txt', 'f.txt'],
  ['open:/home/someone/x.txt', 'open:x.txt'],
  ['</home/someone/x>', '<x>'],
];

test('TC-form-check-crash-reason-10 a forward-slash UNC path and a rooted path after a colon or an angle bracket are cut', () => {
  for (const [text, cut] of UNUSUAL_CUTS) assert.equal(withoutMachinePaths(text, SPACED_ROOT, '/home/nobody'), cut);
});

const FOLLOWED_HOMES = [String.raw`C:\Users\iskan`, String.raw`C:\Users\John Smith`];
const FOLLOWERS = [';', '}', '!', '&', '#'];
const lastSegmentOf = (home) => new RegExp(home.split('\\').pop().split(' ').join('|'));

describe('TC-form-check-crash-reason-11 the home followed by any character a message puts after a path is cut to ~', () => {
  for (const home of FOLLOWED_HOMES) {
    test(`TC-form-check-crash-reason-11 ${home}`, () => {
      const examples = [[`open [${home}] x`, 'open [~] x'], ...FOLLOWERS.map((follower) => [`${home}${follower}`, `~${follower}`])];
      for (const [text, cut] of examples) {
        const form = withoutMachinePaths(text, SPACED_ROOT, home);

        assert.equal(form, cut);
        assert.doesNotMatch(form, lastSegmentOf(home));
      }
    });
  }
});

const ROOT_HOMES = [['a home of /', '/'], ['an empty home', ''], ['a home of a drive root', 'C:\\']];
const NO_PATH = 'Error: EACCES: permission denied, open notes';

describe('TC-form-check-crash-reason-12 a home that is empty or a filesystem root is never replaced', () => {
  for (const [label, home] of ROOT_HOMES) {
    test(`TC-form-check-crash-reason-12 ${label}`, () => {
      assert.equal(withoutMachinePaths(NO_PATH, SPACED_ROOT, home), NO_PATH);
    });
  }
});

test('TC-form-check-crash-reason-13 an unencoded file URL under a home with a space leaves no part of the user name', () => {
  const form = withoutMachinePaths('load file:///C:/Users/John Smith/x.mjs:3', SPACED_ROOT, String.raw`C:\Users\John Smith`);

  assert.doesNotMatch(form, /John|Smith/);
  assert.equal(form, 'load x.mjs:3');
});

const BESIDE_HOME_CUTS = [
  ['/home/user', '/home/user-data/proj', 'open /home/user-data/proj/src/a.go', 'open src/a.go'],
  ['/home/user', '/home/user-data/proj', 'load file:///home/user-data/proj/a.mjs:3', 'load a.mjs:3'],
  [String.raw`C:\Users\jo`, String.raw`C:\Users\john\proj`, String.raw`open C:\Users\john\proj\src\a.go`, 'open src/a.go'],
  [String.raw`C:\Users\John Smith`, String.raw`D:\work\proj`, String.raw`open C:\Users\John Smith.old\x`, 'open x'],
];

test('TC-form-check-crash-reason-14 a folder beside the home whose name starts with the home name keeps its own cut', () => {
  for (const [home, root, text, cut] of BESIDE_HOME_CUTS) assert.equal(withoutMachinePaths(text, root, home), cut);
});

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
const PLAIN_ROOT = String.raw`D:\work\proj`;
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

const PARSE_ERROR_CUTS = [
  [String.raw`SyntaxError: Unexpected token 'C', "C:\\Users\\jo\\x" is not valid JSON`, PLAIN_ROOT, '/home/nobody', `SyntaxError: Unexpected token 'C', "x" is not valid JSON`],
  [String.raw`SyntaxError: Unexpected token 'C', "C:\\Users\\jo" is not valid JSON`, PLAIN_ROOT, String.raw`C:\Users\jo`, `SyntaxError: Unexpected token 'C', "~" is not valid JSON`],
  [String.raw`SyntaxError: Unexpected token 'C', ..."folder": C:\\Users\\John Smith\\work\\csv tidy\\wt"... is not valid JSON`, SPACED_ROOT, '/home/nobody', `SyntaxError: Unexpected token 'C', ..."folder": wt"... is not valid JSON`],
];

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

describe('TC-doubled-backslash-paths-04 a JSON parse error that quotes a doubled path keeps its snippet and loses the path', () => {
  testDoubled('TC-doubled-backslash-paths-04', PARSE_ERROR_CUTS);
});
