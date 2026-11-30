import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { NOBODY, PLAIN_ROOT, SPACED_ROOT, assertEscaped, testEscaped, withoutMachinePaths } from './support.mjs';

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
