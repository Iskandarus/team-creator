import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { NOBODY, PLAIN_ROOT, testEscaped, withoutMachinePaths } from './support.mjs';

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
