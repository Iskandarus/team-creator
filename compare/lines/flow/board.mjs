// The lines of the board: the Status options in their order, and the Agent and Test on fields, read from the board the setup makes.

import { testerGroups } from '../team/roles.mjs';
import { areMissing, close, listed, missing, same, sameSet, spoken, without } from '../verdict.mjs';

function statuses(reference, team) {
  const options = team.board.Status ?? [];
  const wanted = reference.board.statuses;
  const value = listed(options);
  const absent = without(wanted, options);
  if (absent.length > 0) return missing(value, areMissing(absent));
  if (options.join('\n') === wanted.join('\n')) return same(value);
  return close(value, sameSet(options, wanted) ? 'in another order' : `adds ${spoken(without(options, wanted))}`);
}

function agentFields(reference, team) {
  const agent = team.board.Agent;
  const testOn = team.board['Test on'];
  const value = `Agent ${agent ? listed(agent) : 'absent'}; Test on ${testOn ? listed(testOn) : 'absent'}`;
  if (!agent) return missing(value, 'no Agent field');
  const testers = testerGroups(team).length > 0;
  if (testers && !testOn) return missing(value, 'no Test on field while the team has testers');
  const wanted = [...Object.keys(team.config.roles ?? {}), ...Object.keys(team.config.agents ?? {})];
  const absent = without(wanted, agent);
  if (absent.length > 0) return close(value, `the Agent options lack ${spoken(absent)}`);
  if (!testers && testOn) return close(value, 'Test on without testers');
  return same(value);
}

export const BOARD_LINES = [
  { id: 'L20', line: 'Board statuses', category: 'board', evidence: 'the board of the setup: Status', judge: statuses },
  { id: 'L21', line: 'Agent and Test on fields', category: 'board', evidence: 'the board of the setup: Agent, Test on', judge: agentFields },
];
