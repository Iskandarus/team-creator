// The lines of the cycle: test design first, cases by ID in every author, the review rounds, QA, and the owner with the merge.

import { teamRoles, testerGroups } from '../team/roles.mjs';
import { close, listed, missing, same, sameSet, spoken, without, wrong } from '../verdict.mjs';

const CONFIG = 'autopilot.config.json';

function testDesign(reference, team) {
  const levels = reference.cycle.levels.filter((level) => team.testCasesDoc.includes(`\`${level}\``));
  const designer = Boolean(team.agents['test-designer']);
  const value = `test-designer: ${designer ? 'yes' : 'no'}; levels ${listed(levels)}`;
  if (!designer || levels.length === 0) return missing(value, designer ? 'docs/workflow/test-cases.md names no level' : 'no test-designer');
  const absent = without(reference.cycle.levels, levels);
  return absent.length > 0 ? close(value, `the levels ${spoken(absent)} are not named`) : same(value);
}

function casesById(reference, team) {
  const authors = teamRoles(team).filter((role) => team.agents[role.name]);
  const withCases = authors.filter((role) => /^## Test cases$/m.test(team.agents[role.name].body));
  const value = listed(withCases.map((role) => role.name));
  if (withCases.length === 0) return missing(value, 'no author file has a Test cases section');
  const lacking = authors.filter((role) => !withCases.includes(role)).map((role) => role.name);
  return lacking.length > 0 ? close(value, `${spoken(lacking)} has no Test cases section`) : same(value);
}

function reviewRounds(reference, team, results) {
  const files = ['reviewer', 'fixer'].filter((name) => team.agents[name]);
  const route = results.L02;
  const value = `${listed(files.map((name) => `${name}.md`))}; route ${route.verdict}`;
  if (files.length < 2) return missing(value, `${spoken(without(['reviewer', 'fixer'], files))}.md is missing`);
  if (route.verdict === 'wrong') return wrong(value, 'the review route of L02 is wrong');
  if (route.verdict === 'missing') return missing(value, 'the review route of L02 is missing');
  return route.verdict === 'close' ? close(value, 'the review route of L02 is close') : same(value);
}

function qa(reference, team, results) {
  const testers = testerGroups(team);
  const paths = team.config.testCases?.desktopPaths ?? [];
  const value = `testers ${listed(testers.map(({ agent }) => agent))}; desktopPaths ${listed(paths)}`;
  const desktopPaths = sameSet(paths, reference.cycle.desktopPaths) ? null : `desktopPaths ${listed(paths)}, not ${listed(reference.cycle.desktopPaths)}`;
  if (testers.length === 0 && Object.keys(reference.roles.testers).length === 0) return desktopPaths ? close(value, desktopPaths) : same(value);
  if (testers.length === 0) return missing(value, 'no tester');
  const notes = [];
  if (results.L04.verdict !== 'same') notes.push(`testers: ${results.L04.note}`);
  if (desktopPaths) notes.push(desktopPaths);
  return notes.length > 0 ? close(value, notes.join('; ')) : same(value);
}

function ownerAndMerge(reference, team) {
  const waiting = (team.board.Status ?? []).includes('Waiting for owner');
  const channel = team.spec?.owner?.channel ?? 'unknown';
  const merges = team.spec?.owner?.merges ?? '';
  const byOwner = /owner/i.test(merges) && /merge/i.test(merges);
  const value = `Waiting for owner: ${waiting ? 'yes' : 'no'}; channel ${channel}; merges: ${merges || 'unsaid'}`;
  if (!waiting) return missing(value, 'the board has no Waiting for owner');
  if (!byOwner) return missing(value, 'the owner does not merge');
  return channel === reference.cycle.channel ? same(value) : close(value, `the channel is ${channel}, not ${reference.cycle.channel}`);
}

export const CYCLE_LINES = [
  { id: 'L15', line: 'Test design first', category: 'cycle', evidence: '.claude/agents/test-designer.md, docs/workflow/test-cases.md', judge: testDesign },
  { id: 'L16', line: 'Author implements cases by ID', category: 'cycle', evidence: '.claude/agents/<role>.md', judge: casesById },
  { id: 'L17', line: 'Review rounds', category: 'cycle', evidence: '.claude/agents/reviewer.md, fixer.md', judge: reviewRounds },
  { id: 'L18', line: 'QA', category: 'cycle', evidence: `${CONFIG} testers, testCases.desktopPaths`, judge: qa },
  { id: 'L19', line: 'Owner and merge', category: 'cycle', evidence: 'the board, .claude/autopilot-team.lock.json spec.owner', judge: ownerAndMerge },
];
