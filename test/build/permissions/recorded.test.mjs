import { CLONE } from '../../support.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { validSpec } from '../../../build/spec/validate.mjs';
import { SPECS } from '../kit-profile/default-team.mjs';
import { allowWith, permissionsFor } from './support.mjs';

const FLUTTER = ['flutter pub *', 'dart format *', 'flutter analyze *', 'flutter test *'];
const PHOTOS = ['dotnet test *', 'npm ci *', 'npm test *', 'cargo test *', 'cargo fetch *'];

const ALLOWED = {
  'specs/go-cli.json': ['gofmt -l *', 'go vet *', 'go test *'],
  'specs/python-pipeline.json': ['ruff check *', 'ruff format *', 'pytest -q *'],
  'specs/web-front-end.json': ['node --test *', 'npm ci *', 'npm run *', 'npm test *'],
  'specs/worked-example.json': ['node --test *', ...FLUTTER],
  'runs/agent-office-empty/spec.json': FLUTTER,
  'runs/pdm-no-team/spec.json': PHOTOS,
  'runs/pdm-own-claude/spec.json': PHOTOS,
  'runs/secretgram-description/spec.json': FLUTTER,
  'runs/tgrm-rebuild-client/spec.json': ['node --test *', ...FLUTTER, 'node scripts/check-schema-model.mjs *'],
};

test('TC-settings-gaps-06 every model spec and recorded run has its allow list here', () => {
  assert.deepEqual(Object.keys(ALLOWED).sort(), [...SPECS].sort());
});

for (const [path, patterns] of Object.entries(ALLOWED)) {
  test(`TC-settings-gaps-06 the allow list of a recorded team stays as it is: ${path}`, () => {
    const spec = validSpec(JSON.parse(readFileSync(join(CLONE, path), 'utf8')));

    assert.deepEqual(permissionsFor(spec).allow, allowWith(patterns));
  });
}
