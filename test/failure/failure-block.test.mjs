import { sectionOf, specOf } from '../support.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { teamFiles } from '../../build/render/files.mjs';
import { validSpec } from '../../build/spec/validate.mjs';

const KEYS = ['category', 'retryable', 'message', 'attempted', 'log', 'tried', 'partial', 'state', 'alternatives'];
const CATEGORIES = ['transient', 'validation', 'permission', 'business'];
const SPECS = ['python-pipeline', 'go-cli', 'worked-example'];

function agentsOf(name) {
  const files = teamFiles(validSpec(specOf(name)));
  return [...files].filter(([path]) => path.startsWith('.claude/agents/')).map(([path, text]) => [path.replace('.claude/agents/', ''), text]);
}

const failureOf = (text) => (text.includes('\n## Failure') ? sectionOf(text, 'Failure') : null);

function missingFromFailure(name, text) {
  const section = failureOf(text);
  if (section === null) return [`${name}: no Failure section`];
  const missing = [];
  for (const key of KEYS) if (!section.includes(`\`${key}\``)) missing.push(`${name}: key ${key}`);
  for (const category of CATEGORIES) if (!section.includes(`\`${category}\``)) missing.push(`${name}: category ${category}`);
  if (!/`retryable`[^.\n]*only[^.\n]*`transient`/.test(section)) missing.push(`${name}: retryable only for transient`);
  return missing;
}

test('TC-failure-block-in-kit-03 every rendered agent has one Failure section, the retry rules and the decisions-folder rule', () => {
  let seen = 0;
  for (const spec of SPECS) {
    for (const [name, text] of agentsOf(spec)) {
      seen += 1;
      const label = `${spec}/${name}`;
      assert.deepEqual(missingFromFailure(label, text), []);
      assert.equal(text.split('\n## Failure').length, 2, label);
      const section = failureOf(text);
      assert.match(section, /at most twice with a short wait/, label);
      assert.match(section, /never retry `validation`, `permission` and `business`/, label);
      assert.match(section, /never report it as nothing found or an empty result/, label);

      const decisions = sectionOf(text, 'Decisions first');
      assert.match(decisions, /the decisions folder the brief names first/, label);
      assert.match(decisions, /\$\(git rev-parse --path-format=absolute --git-common-dir\)[^\n]*only when the brief names none/, label);
      assert.match(decisions, /none of its files[^\n]*`permission` failure/, label);

      const author = validSpec(specOf(spec)).roles.map((role) => role.name).includes(name.replace(/\.md$/, ''));
      assert.equal(/Status of `\.scratch\/task-notes\.md`/.test(section), author, label);
    }
  }
  assert.equal(seen, 19);
});

test('TC-failure-block-in-kit-04 the check names the file and the item when a key, a category, the heading or the retry rule is removed', () => {
  const [name, original] = agentsOf('go-cli').find(([file]) => file === 'reviewer.md');
  assert.deepEqual(missingFromFailure(name, original), []);
  const removals = [
    ['key partial', original.replaceAll('`partial`', 'partial')],
    ['category business', original.replaceAll('`business`', 'business')],
    ['no Failure section', original.replace('\n## Failure', '\n## Trouble')],
    ['retryable only for transient', original.replace('true only for `transient`', 'true for `transient` and `permission`')],
  ];
  for (const [item, text] of removals) {
    assert.notEqual(text, original, item);
    const missing = missingFromFailure(name, text);
    assert.ok(missing.length > 0, item);
    assert.ok(missing.every((line) => line.startsWith(`${name}: `)), item);
    assert.ok(missing.includes(`${name}: ${item}`), item);
  }
});
