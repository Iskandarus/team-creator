import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { STACK_AND_REPOSITORY, TESTING, asksCodeLanguage, asksWhatOrForWhom, questionsOf, technicalWords } from '../live/checks.mjs';
import { CSVTIDY_DEFERRED, HEADINGS, deferredTopics, sectionsOf, statesChoice, summaryGaps } from '../live/choices.mjs';
import { CLONE } from './support.mjs';

const [STATICCHECK, PARALLEL] = CSVTIDY_DEFERRED.map(({ pattern }) => pattern);

test('the dry run reads the numbered questions of a message, their options included', () => {
  const message = 'Thanks, that helps.\n\n1. Who should see the votes?\n   - only the members (recommended)\n   - anyone with the link\n2. **Light or dark?**\n3. Noted: you break ties.\n\nAnswer by number.';
  assert.deepEqual(questionsOf(message), ['Who should see the votes? - only the members (recommended) - anyone with the link', '**Light or dark?**']);
  assert.deepEqual(questionsOf('Nothing is changed yet.\n\n**Which language do you want me to ask you in?**\n\nGit stays English.'), ['**Which language do you want me to ask you in?**']);
  assert.deepEqual(questionsOf('**Which language do you want me to ask you in?** For example English.\n\nGit stays English.'), ['**Which language do you want me to ask you in?** For example English.']);
});

test('the dry run finds the technical words in their forms and in any case', () => {
  assert.deepEqual(technicalWords('Which database and which APIs, and is CI fine? Nodes of a graph count as nodes.'), ['API', 'CI', 'database', 'Node']);
  assert.deepEqual(technicalWords('Where are the repositories deployed, is a linter linting it, docker or typescript?'), ['repository', 'lint', 'deploy', 'Docker', 'TypeScript']);
  assert.deepEqual(technicalWords('A deployment, a repo, migrations, React and Node.js.'), ['migration', 'repository', 'deploy', 'React', 'Node']);
  assert.deepEqual(technicalWords('Is the city nice? The clinic has a stacking chair and a decision.'), []);
  assert.deepEqual(technicalWords('How should the page react when two books tie, and how did members react before?'), []);
  assert.deepEqual(technicalWords('Is it built with React or ReactJS?'), ['React']);
});

test('the dry run finds a question about what the product does or for whom, in its usual words', () => {
  for (const question of ['What should the page do, and for whom?', 'Who will use the page?', 'Who will use the app day to day?', 'Who is going to be using the site?', 'What is the page for?', 'What do you want it to do?', 'Who is it for?', 'What problem does it solve?', 'Who is going to use it?']) assert.ok(asksWhatOrForWhom(question), question);
  for (const question of ['Should members see who voted for what?', 'Who should see the votes?', 'What should happen when two books tie?', 'What would you like to do about ties?', 'Who breaks a tie?', 'Who will use the admin side to add books?', "Who will use the app's admin side?"]) assert.ok(!asksWhatOrForWhom(question), question);
  assert.ok(asksCodeLanguage('Which language is the code written in?'));
  assert.ok(asksCodeLanguage('Which programming language should it use?'));
  assert.ok(asksCodeLanguage('Which language is the code written in? I ask because the README does not say.'));
  assert.ok(!asksCodeLanguage('Which language do you want to be asked in?'));
  assert.ok(!asksCodeLanguage('**Question 1: Which language do you want me to ask and report in?** Everything that goes into git stays English either way.'));
  assert.ok(!asksCodeLanguage('Which language should I ask in?'));
  assert.ok(!asksCodeLanguage('**Which language do you want me to ask you questions in?** For example English, or another language.'));
});

test('the dry run counts a question for Stack and repository or Testing only by the words of that topic', () => {
  for (const question of ['Are gofmt and go vet the checks in use, and is main green today?', 'May the code move into cmd/csvtidy/ and internal/?', 'Is go.sum the only generated or vendored file?']) assert.match(question, STACK_AND_REPOSITORY);
  for (const question of ['Which output format should --report use?', 'Which folder should the notes go in?', 'Should the version be printed on start?']) assert.doesNotMatch(question, STACK_AND_REPOSITORY);
  for (const question of ['What may an integration test use?', 'Where does the test data live?', 'How long may a full test run take?']) assert.match(question, TESTING);
  assert.doesNotMatch('Which tests should come first?', TESTING);
});

test('the dry run ties a stated choice to the topic the owner left to the creator', () => {
  assert.ok(statesChoice('- **staticcheck:** I chose to leave it out because it is not installed, not to add it now.', STATICCHECK));
  assert.ok(statesChoice('Two tasks at a time, since one machine runs them.', PARALLEL));
  assert.ok(!statesChoice('**3. Not taken**\n- `staticcheck` in the always-on set: not installed.', STATICCHECK));
  assert.ok(!statesChoice('- **staticcheck:** I chose not to add it. It is not installed.', STATICCHECK));
  assert.ok(!statesChoice('I will add the race detector, because it finds bugs vet misses.', STATICCHECK));
  assert.ok(!statesChoice('Noted.', STATICCHECK));
});

test('the dry run finds the topics a reply leaves to the creator, by the answer or by the question it answers', () => {
  const message = '5. Which checks run on every change: gofmt and go vet, or staticcheck too?\n6. How many tasks may run at once?\n7. Which GitHub account?';
  assert.deepEqual(deferredTopics(message, '5. gofmt and vet. Whether to add staticcheck: decide yourself.\n6. Two.\n7. Decide yourself.', CSVTIDY_DEFERRED).map(({ topic }) => topic), ['staticcheck']);
  assert.deepEqual(deferredTopics(message, '5. gofmt and vet. 6. Decide yourself. 7. Mine.', CSVTIDY_DEFERRED).map(({ topic }) => topic), ['tasks at once and the round cap']);
  assert.deepEqual(deferredTopics(message, '7. Decide yourself.', CSVTIDY_DEFERRED), []);
  assert.deepEqual(deferredTopics('Should I add staticcheck?', 'Decide yourself.', CSVTIDY_DEFERRED).map(({ topic }) => topic), ['staticcheck']);
});

test('every deferred topic of the dry run is one the csvtidy answers leave to the creator', () => {
  const lines = readFileSync(join(CLONE, 'creator', 'runs', 'csvtidy-developer', 'answers.md'), 'utf8').split('\n');
  for (const { topic, pattern } of CSVTIDY_DEFERRED) assert.ok(lines.some((line) => pattern.test(line) && /decide yourself/i.test(line)), topic);
});

test('the dry run names what the summary before the go leaves out, reading roles and testers in their sections', () => {
  const summary = [
    '**1. Roles**',
    '- `web` writes the page, because the product is one page',
    '**2. Testers**',
    '- `qa-web` opens the page in a browser at phone width',
    '**3. Not taken**',
    '- A web-design tool: the drawings in the chat are enough for you to approve.',
    '**4. Language:** English. Questions: the bot.',
  ].join('\n');
  assert.deepEqual(summaryGaps(summary, ['web', 'design'], ['qa-web', 'qa-mobile']), ['the role design with a reason', 'the tester qa-mobile with what it checks', 'who merges']);
  assert.deepEqual(summaryGaps('Roles:\n- web: writes the page, because the product is one page\nNot taken: a tester, since you check yourself.\nLanguage: English. Questions: the bot. You merge.', ['web']), []);
});

test('a technical word inside a variable name is not read as the word', () => {
  assert.deepEqual(technicalWords('Is `TELEGRAM_API_ID` the name of the key, and AUTOPILOT_API_URL its address?'), []);
  assert.deepEqual(technicalWords('Which API key does it need?'), ['API']);
});

test('TC-creator-rebuild-run-gaps-02 a heading whose words include the guide\'s heading counts as present, and a missing one is reported', () => {
  const summary = ['## 1. Roles', '- web: writes the page', '## 2. Testers', '## 3. Choices not taken', '- a web-design tool', '## 4. Language', '## 5. Questions', '## 6. Merges', '## 7. Secrets', '## 8. First tasks'].join('\n');
  assert.deepEqual(HEADINGS.filter((heading) => !sectionsOf(summary).has(heading)), []);
  assert.deepEqual(sectionsOf(summary).get('not taken'), ['## 3. Choices not taken', '- a web-design tool']);
  const without = summary.replace('## 3. Choices not taken\n- a web-design tool\n', '');
  assert.deepEqual(HEADINGS.filter((heading) => !sectionsOf(without).has(heading)), ['not taken']);
});

test('a line that only mentions a heading in a sentence is no heading', () => {
  assert.equal(sectionsOf('We left some things out that were not taken up by the owner today').size, 0);
});

test('a bullet line that holds a heading word is no heading', () => {
  const summary = ['## Roles', '- Language: English', '* no merges', '## Language'].join('\n');
  assert.deepEqual(sectionsOf(summary).get('roles'), ['## Roles', '- Language: English', '* no merges']);
  assert.deepEqual(sectionsOf(summary).get('language'), ['## Language']);
});

test('a heading line holds the heading words and at most two more', () => {
  assert.deepEqual([...sectionsOf('the choices not taken').keys()], ['not taken']);
  assert.equal(sectionsOf('all the choices not taken').size, 0);
});
