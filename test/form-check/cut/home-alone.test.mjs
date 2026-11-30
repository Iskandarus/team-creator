import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { NOBODY, PLAIN_ROOT, testEscaped, withoutMachinePaths } from './support.mjs';

const SPACED_HOME = String.raw`C:\Users\John Smith`;

const ALONE_CUTS = [
  ['open /home/jdoe', 'open ...'],
  ['open /Users/jdoe', 'open ...'],
  [String.raw`open C:\Users\jdoe`, 'open ...'],
  ['open C:/Users/jdoe', 'open ...'],
  [String.raw`open c:\users\jdoe`, 'open ...'],
  [String.raw`open C:\Users\jdoe`, 'open ...'],
  [String.raw`open C:\\Users\\jdoe`, 'open ...'],
  [String.raw`open \Users\jdoe`, 'open ...'],
  ["open '/home/John Smith'", "open '...'"],
  [String.raw`open "C:\Users\John Smith"`, 'open "..."'],
  ['open file:///home/jdoe', 'open ...'],
  ['open file:///C:/Users/John%20Smith', 'open ...'],
];

describe('TC-home-folder-alone-01 another user home folder written alone is cut to ... with no user name left', () => {
  testEscaped('TC-home-folder-alone-01', ALONE_CUTS);
});

const SURROUNDED_CUTS = [
  ['a;/home/jdoe', 'a;...'],
  ['{/home/jdoe}', '{...}'],
  [']/Users/jdoe', ']...'],
  ['a[i]/home/jdoe', 'a[i]...'],
  ['open /home/jdoe, then', 'open ..., then'],
  ['open /home/jdoe.', 'open ....'],
  ['open /home/jdoe:3', 'open ...:3'],
  ['open "/home/jdoe"', 'open "..."'],
  ['open /home/jdoe /home/ann', 'open ... ...'],
  ['open /home/jdoe/', 'open .../'],
  ['open C:\\Users\\jdoe\\', 'open ...'],
];

describe('TC-home-folder-alone-02 the characters around a lone home folder stay and the path is ...', () => {
  testEscaped('TC-home-folder-alone-02', SURROUNDED_CUTS);
});

const BELOW_HOME_CUTS = [
  ['open /home/jdoe/x', 'open x'],
  ['open /home/jdoe/x/y', 'open y'],
  ['open /home/jdoe/.config', 'open .config'],
  [String.raw`open C:\Users\jdoe\x`, 'open x'],
  ['open /home/nobody', 'open ~'],
  ['open /home/nobody.', 'open ~.'],
  ['open /home/nobody/x', 'open x'],
  [String.raw`open C:\Users\John Smith`, 'open ~', PLAIN_ROOT, SPACED_HOME],
  ['open C:/Users/John Smith/x', 'open x', PLAIN_ROOT, SPACED_HOME],
  [String.raw`open C:\Users\jdoe`, 'open ...', PLAIN_ROOT, SPACED_HOME],
  [String.raw`open 'C:\Users\John Smith\Desktop\other.txt'`, "open 'other.txt'", PLAIN_ROOT, SPACED_HOME],
  [']/home/jdoe', ']~', PLAIN_ROOT, '/home/jdoe'],
];

describe('TC-home-folder-alone-03 a path below a home-like folder is its file name and the run home is ~', () => {
  testEscaped('TC-home-folder-alone-03', BELOW_HOME_CUTS);
});

const HOME_LIKE_ROOT_CUTS = [
  ['open /home/jdoe', 'open .', '/home/jdoe', NOBODY],
  ['open /home/jdoe/src/a.go', 'open src/a.go', '/home/jdoe', NOBODY],
  [String.raw`open C:\Users\jdoe`, 'open ...', String.raw`C:\Users\jdoe\proj`, NOBODY],
  [String.raw`open C:\Users\jdoe\proj\src\a.go`, 'open src/a.go', String.raw`C:\Users\jdoe\proj`, NOBODY],
  ['open /home/jdoe', 'open ~', '/home/jdoe/proj', '/home/jdoe'],
  ['open /home/jdoe', 'open ~', '/home/jdoe', '/home/jdoe'],
];

describe('TC-home-folder-alone-04 a home-like root is never ... and a home-like parent of the root is', () => {
  testEscaped('TC-home-folder-alone-04', HOME_LIKE_ROOT_CUTS);
});

const LOOKALIKE_CUTS = [
  ['open /home', 'open home'],
  ['open /Users', 'open Users'],
  [String.raw`open C:\Users`, 'open Users'],
  ['open C:\\Users\\', 'open Users'],
  ['open /home/', 'open home/'],
  ['open /homework', 'open homework'],
  ['open /homework/x', 'open x'],
  ['open /Users2/x', 'open x'],
  ['open /tmp/Users', 'open Users'],
];
const LOOKALIKES = ['open src/home/jdoe', 'open ./home/jdoe', 'see https://github.com/home/jdoe', 'open ...'];

describe('TC-home-folder-alone-05 text that only looks like a lone home folder keeps the cut it has, with no ...', () => {
  testEscaped('TC-home-folder-alone-05', LOOKALIKE_CUTS);
  for (const text of LOOKALIKES) {
    test(`TC-home-folder-alone-05 ${text} stays`, () => assert.equal(withoutMachinePaths(text, PLAIN_ROOT, NOBODY), text));
  }
});

const ESCAPED_ALONE_CUTS = [
  [String.raw`open \\Users\\jdoe`, 'open ...'],
  [String.raw`open \\\\Users\\\\jdoe`, 'open ...'],
  [String.raw`open "C:\\Users\\John Smith"`, 'open "..."'],
  ['open file://host/home/jdoe', 'open ...'],
  ['open file://host/Users/jdoe', 'open ...'],
  ['open file://host/home/jdoe/x', 'open x'],
];

describe('TC-home-folder-alone-06 a lone home folder that could read as a UNC path or a hosted file URL is ... on every platform', () => {
  testEscaped('TC-home-folder-alone-06', ESCAPED_ALONE_CUTS);
  test(String.raw`TC-home-folder-alone-06 the UNC path \\srv\Users\jdoe is not home-like and keeps its file name`, () => {
    assert.equal(withoutMachinePaths(String.raw`open \\srv\Users\jdoe`, PLAIN_ROOT, NOBODY), 'open jdoe');
  });
});
