import assert from 'node:assert/strict';
import { test } from 'node:test';
import { standIn, standInPrompt } from '../../live/session.mjs';

const FACTS = '- F01. Ask me in English.\n- F22. A new worktree needs `secrets.json` and `third_party/tdlib/`.\n';

test('the stand-in owner is told to give the folders, paths and commands of a fact word for word, not a summary', () => {
  const prompt = standInPrompt(FACTS, '1. What does a new copy of the work need?');

  assert.match(prompt, /names folders, paths, files, commands, variables or titles, give every one of them word for word/);
  assert.ok(prompt.indexOf('word for word') < prompt.indexOf('# The facts'));
  assert.ok(prompt.includes(FACTS));
});

test('the stand-in owner answers whether a list is complete from the facts alone, and keeps the fallback for what no fact speaks to', () => {
  const prompt = standInPrompt(FACTS, '1. A new copy needs `secrets.json`. Is that complete?');

  assert.match(prompt, /asks whether a list is complete, or for anything else, is answered by what the facts name: say that is all, with no fallback/);
  assert.match(prompt, /from a list to pick all that apply, pick what the facts support and leave the rest unpicked, with no fallback/);
  assert.match(prompt, /\[fallback\] only for a question, or a choice it offers, that no fact speaks to/);
  assert.ok(prompt.indexOf('that is all') < prompt.indexOf('# The facts'));
});

const replies = (...texts) => {
  const prompts = [];
  const ask = (args, input) => {
    prompts.push(input);
    return { text: texts[prompts.length - 1], cost: 0.5 };
  };
  return { ask, prompts };
};

test('the stand-in owner is asked once more with the same prompt when its reply is not the JSON it must give', () => {
  const { ask, prompts } = replies('This message does not include a task or a question.', '{"reply": "1. Windows only. [F01]", "go": false}');

  const answer = standIn({ answers: FACTS, message: '1. Which systems?', folder: '.', env: {}, ask });

  assert.deepEqual(answer, { reply: '1. Windows only. [F01]', go: false, cost: 1 });
  assert.equal(prompts.length, 2);
  assert.equal(prompts[1], prompts[0]);
});

test('the stand-in owner is asked once only when its first reply is the JSON it must give', () => {
  const { ask, prompts } = replies('{"reply": "Go.", "go": true}');

  assert.deepEqual(standIn({ answers: FACTS, message: 'Build it?', folder: '.', env: {}, ask }), { reply: 'Go.', go: true, cost: 0.5 });
  assert.equal(prompts.length, 1);
});

test('the stand-in owner keeps its raw second reply when neither reply is the JSON it must give', () => {
  const { ask, prompts } = replies('No task here.', '  Still no task here.  ');

  assert.deepEqual(standIn({ answers: FACTS, message: '1. Which systems?', folder: '.', env: {}, ask }), { reply: 'Still no task here.', go: false, cost: 1 });
  assert.equal(prompts.length, 2);
});
