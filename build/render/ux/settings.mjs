// The fields of its configuration a kit takes the UX folders, the profile and the learned rules of a project in, as the answers they get.

import { UX_RULES } from '../../../setup/kit-check/profile/capabilities.mjs';
import { UX_PROFILE, UX_RULES_FILE } from './files.mjs';

const settingsIn = ({ capabilities: { [UX_RULES]: rules } }) => Object.entries(rules?.settings ?? {});

/** The fields the kit of `profile` declares for them, as dotted names. */
export const uxFields = (profile) => settingsIn(profile).map(([, field]) => field);

/** The same fields as a profile names the keys of a configuration, each with the answer it takes. */
export const uxValues = (profile) => settingsIn(profile).map(([name, key]) => ({ key, answer: `ux.${name}` }));

/** What each of those answers is for the UX answers `ux` of a valid spec; undefined for one it does not give. */
export const uxAnswers = (ux) => ({ 'ux.folders': ux?.folders, 'ux.profile': ux && UX_PROFILE, 'ux.rules': ux && UX_RULES_FILE });
