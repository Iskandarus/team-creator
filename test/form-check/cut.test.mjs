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

const NOBODY = '/home/nobody';
const LEAKS = /jdoe|iskan|jo\\|John|Smith/;
const singleFormOf = (text) => text.replace(/\\+/g, '\\');

/** One example of an escaped path: its cut, no backslash or user name left, and unless `single` is false the same cut of its single form. */
function assertEscaped([text, cut, root = PLAIN_ROOT, home = NOBODY], { single = true } = {}) {
  const form = withoutMachinePaths(text, root, home);

  assert.equal(form, cut);
  if (single) assert.equal(withoutMachinePaths(singleFormOf(text), root, home), form);
  assert.ok(!form.includes('\\'), form);
  assert.doesNotMatch(form, LEAKS);
}

const testEscaped = (id, examples) => {
  for (const example of examples) test(`${id} ${example[0]} with home ${example[3] ?? NOBODY}`, () => assertEscaped(example));
};

const ESCAPED_OUTSIDE_CUTS = [
  [String.raw`open C:\\\\Users\\\\jdoe\\\\x`, 'open x'],
  [String.raw`open C:\\\Users\\\jdoe\\\x`, 'open x'],
  [String.raw`open "C:\\\\Users\\\\John Smith\\\\x"`, 'open "x"'],
  [String.raw`open C:\\\\\\\\Users\\\\\\\\jdoe\\\\\\\\x, then`, 'open x, then'],
  [String.raw`open C:\\\Users\jdoe\\\\x.`, 'open x.'],
  [String.raw`open \\\\\\\\server\\\\share\\\\jdoe\\\\f.txt`, 'open f.txt'],
];

describe('TC-escaped-paths-and-snippets-01 a path escaped more than once outside the home and every root is cut to its file name', () => {
  testEscaped('TC-escaped-paths-and-snippets-01', ESCAPED_OUTSIDE_CUTS);
});

const JDOE = String.raw`C:\Users\jdoe`;
const ROOT_IN_HOME = String.raw`C:\Users\jdoe\work\proj`;
const ESCAPED_HOME_CUTS = [
  [String.raw`open 'C:\\\\Users\\\\jdoe'`, "open '~'", PLAIN_ROOT, JDOE],
  [String.raw`open C:\\\\Users\\\\jdoe.`, 'open ~.', PLAIN_ROOT, JDOE],
  [String.raw`open C:\\\\Users\\\\jdoe\\\\Desktop\\\\other.txt`, 'open other.txt', PLAIN_ROOT, JDOE],
  [String.raw`open D:\\\\work\\\\proj\\\\src\\\\a.go`, 'open src/a.go', PLAIN_ROOT, JDOE],
  [String.raw`open D:\\\\\\\\work\\\\\\\\proj\\\\\\\\src\\\\\\\\a.go`, 'open src/a.go', PLAIN_ROOT, JDOE],
  [String.raw`git -C D:\\\\work\\\\proj rev-parse`, 'git -C . rev-parse', PLAIN_ROOT, JDOE],
  [String.raw`open 'C:\\\\Users\\\\jdoe\\\\work\\\\proj\\\\src\\\\a.go'`, "open 'src/a.go'", ROOT_IN_HOME, JDOE],
  [String.raw`open C:\\\\Users\\\\jdoe`, 'open ~', ROOT_IN_HOME, JDOE],
];

describe('TC-escaped-paths-and-snippets-02 an escaped home, a path under it and a path in a root are cut as their single forms are', () => {
  testEscaped('TC-escaped-paths-and-snippets-02', ESCAPED_HOME_CUTS);
});

const ROOTED_BACKSLASH_CUTS = [
  [String.raw`path=\\Users\\jdoe\\f.txt`, 'path=f.txt'],
  [String.raw`{\\Users\\jdoe\\f.txt}`, '{f.txt}'],
  [String.raw`a;\\Users\\jdoe\\f.txt`, 'a;f.txt'],
  [String.raw`[\\server\\share\\jdoe\\f.txt]`, '[f.txt]'],
  [String.raw`]\\server\\users\\jdoe\\f`, ']f'],
  [String.raw`path=\\\\Users\\\\jdoe\\\\f.txt`, 'path=f.txt'],
  [String.raw`open \Users\jdoe\f.txt`, 'open f.txt'],
];

describe('TC-escaped-paths-and-snippets-03 a backslash-rooted path of two or more segments after a delimiter is cut to its file name', () => {
  testEscaped('TC-escaped-paths-and-snippets-03', ROOTED_BACKSLASH_CUTS);
});

const ESCAPED_RELATIVE = [String.raw`open src\\\\a\\\\b.go`, String.raw`open src\\\a\\\b.go`, String.raw`open c++\\a\\b.go`, String.raw`open c++\\\\a\\\\b.go`, String.raw`open c++\a\b.go`, String.raw`path=src\\a\\b.go`, String.raw`expected "\n" here`];
const ESCAPED_ATTACHED_UNC_CUTS = [
  [String.raw`at\\\\server\\share\\jdoe\\f.txt`, 'atf.txt'],
  [String.raw`x-\\\\\\\\server\\\\share\\\\jdoe\\\\f.txt`, 'x-f.txt'],
];

describe('TC-escaped-paths-and-snippets-04 a relative path with equal runs after a name stays, an escaped UNC path after a name is cut', () => {
  for (const text of ESCAPED_RELATIVE) {
    test(`TC-escaped-paths-and-snippets-04 ${text} stays`, () => assert.equal(withoutMachinePaths(text, PLAIN_ROOT, NOBODY), text));
  }
  for (const example of ESCAPED_ATTACHED_UNC_CUTS) {
    test(`TC-escaped-paths-and-snippets-04 ${example[0]} is cut`, () => assertEscaped(example, { single: false }));
  }
});

const SNIPPET_CUTS = [
  [String.raw`SyntaxError: Unexpected token 'x', ..."rs\\iskan", x]" is not valid JSON`, `SyntaxError: Unexpected token 'x', "..." is not valid JSON`],
  [String.raw`SyntaxError: Unexpected token 'C', "C:\\Users\\jo\\x" is not valid JSON`, `SyntaxError: Unexpected token 'C', "..." is not valid JSON`],
  [`SyntaxError: Unexpected token 'j', "{"user": jdoe, "x": 1}"... is not valid JSON`, `SyntaxError: Unexpected token 'j', "..." is not valid JSON`],
  [String.raw`SyntaxError: Unexpected token 'C', ..."folder": C:\\Users\\John Smith\\work\\csv tidy\\wt"... is not valid JSON`, `SyntaxError: Unexpected token 'C', "..." is not valid JSON`, SPACED_ROOT],
  ['SyntaxError: "jdoe notes" is not valid JSON', 'SyntaxError: "..." is not valid JSON'],
  [String.raw`SyntaxError: D:\work\proj\autopilot.config.json: Unexpected token 'j', ..."user": jdoe}" is not valid JSON`, `SyntaxError: autopilot.config.json: Unexpected token 'j', "..." is not valid JSON`],
];
const SNIPPETLESS = ['SyntaxError: Unexpected end of JSON input', "SyntaxError: Expected property name or '}' in JSON at position 1 (line 1 column 2)", 'autopilot.config.json: the file is not valid JSON.'];

describe('TC-escaped-paths-and-snippets-05 the quoted snippet of a JSON parse error becomes "..." and a line with none stays', () => {
  testEscaped('TC-escaped-paths-and-snippets-05', SNIPPET_CUTS);
  for (const text of SNIPPETLESS) {
    test(`TC-escaped-paths-and-snippets-05 ${text} stays`, () => assert.equal(withoutMachinePaths(text, PLAIN_ROOT, NOBODY), text));
  }
});

const DELIMITED_ROOTED_CUTS = [
  ['a;/home/jdoe/x', 'a;x'],
  ['{/home/jdoe/x}', '{x}'],
  ['}/home/jdoe/x', '}x'],
  [']/home/jdoe/x', ']x'],
  ['a;/home/John Smith/x', 'a;x'],
  ['a;/home/jdoe/x;/home/jdoe/y', 'a;y'],
  ['a;/home/jdoe/x, then', 'a;x, then'],
];

describe('TC-forward-paths-after-delimiters-01 a forward-slash rooted path after ; { } or ] is cut to its file name', () => {
  testEscaped('TC-forward-paths-after-delimiters-01', DELIMITED_ROOTED_CUTS);
});

const DELIMITED_UNC_CUTS = [
  ['a;//server/share/jdoe/f', 'a;f'],
  ['{//server/share/jdoe/f}', '{f}'],
  ['}//server/share/jdoe/f', '}f'],
  [']//server/share/jdoe/f', ']f'],
];

describe('TC-forward-paths-after-delimiters-02 a forward-slash UNC path after ; { } or ] is cut whole to its file name', () => {
  testEscaped('TC-forward-paths-after-delimiters-02', DELIMITED_UNC_CUTS);
});

const DELIMITED_URLS = ['{https://github.com/example/csvtidy}', 'a;https://github.com/example/csvtidy', ']https://github.com/example/csvtidy', 'see https://github.com/example/csvtidy and node:fs:735', 'x;// note', 'x;//note'];

describe('TC-forward-paths-after-delimiters-03 a URL or a // that is no UNC path after a delimiter stays', () => {
  for (const text of DELIMITED_URLS) {
    test(`TC-forward-paths-after-delimiters-03 ${text} stays`, () => assert.equal(withoutMachinePaths(text, PLAIN_ROOT, NOBODY), text));
  }
});

const DELIMITED_HOME_AND_ROOT_CUTS = [
  ['{/home/jdoe/x}', '{x}', PLAIN_ROOT, '/home/jdoe'],
  [']/home/jdoe', ']~', PLAIN_ROOT, '/home/jdoe'],
  ['a;/home/jdoe/x', 'a;x', PLAIN_ROOT, '/home/jdoe'],
  ['a;/srv/proj/src/a.go', 'a;src/a.go', '/srv/proj'],
  ['{/srv/proj/src/a.go}', '{src/a.go}', '/srv/proj'],
];

describe('TC-forward-paths-after-delimiters-04 a home or root path after a delimiter is cut to ~ or to the path inside the root', () => {
  testEscaped('TC-forward-paths-after-delimiters-04', DELIMITED_HOME_AND_ROOT_CUTS);
});

const DELIMITED_SNIPPET_CUTS = [
  [`SyntaxError: Unexpected token '/', ..."s": [1]/home/jdoe/x"... is not valid JSON`, `SyntaxError: Unexpected token '/', "..." is not valid JSON`],
  [`SyntaxError: Unexpected token ']', "{"a": [1]}/home/jdoe/x" is not valid JSON`, `SyntaxError: Unexpected token ']', "..." is not valid JSON`],
  ['Error: bad {"p":1}/home/jdoe/x', 'Error: bad {"p":1}x'],
];
const BRACED_SNIPPETLESS = "SyntaxError: Expected property name or '}' in JSON at position 1 (line 1 column 2)";

describe('TC-forward-paths-after-delimiters-05 a JSON snippet with ] or } before a path becomes "..." and a } before a path outside one cuts only the path', () => {
  testEscaped('TC-forward-paths-after-delimiters-05', DELIMITED_SNIPPET_CUTS);
  test(`TC-forward-paths-after-delimiters-05 ${BRACED_SNIPPETLESS} stays`, () => assert.equal(withoutMachinePaths(BRACED_SNIPPETLESS, PLAIN_ROOT, NOBODY), BRACED_SNIPPETLESS));
});
