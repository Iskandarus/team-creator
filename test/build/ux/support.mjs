// The model spec of a web front end with a UI and its UX profile, which the cases of the profile share.

import { specOf } from '../../support.mjs';

export const PROFILE = 'docs/ux/profile.md';

export const UX = {
  users: ['Members of a book club', 'The organiser'],
  scenarios: ['A member proposes a book', 'A member votes for the next book', 'The organiser closes the vote'],
  platforms: ['web', 'android'],
};

export const uiSpec = (ux = UX) => ({ ...specOf('web-front-end'), ui: true, ux });
