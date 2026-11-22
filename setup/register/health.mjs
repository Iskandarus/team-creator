// The check of a registration with the project's own token, answering as scripts/add-project/check.sh does: 0 registered, 1 not this project's, 2 no answer.

import { ServiceError, connect } from '../../.kit/kit/scripts/autopilot/service/api.mjs';

export const HEALTH_TIMEOUT_MS = 10 * 1000;

const NO_ANSWER = (status) => status === 0 || status >= 500;

const unsetLine = (unset) => `${unset.join(' and ')} ${unset.length > 1 ? 'are' : 'is'} not set: set ${unset.length > 1 ? 'them' : 'it'} for your account on this machine as the guide says, then run the check again.`;

function registered(name, board, health) {
  const lines = [`registered: ${name}`];
  if (health.bot_polled_at === null || health.bot_polled_at === undefined) lines.push('The bot has not polled yet: give it a minute after the service starts.');
  if (board !== undefined && health.github_project !== board) lines.push(`The service holds ${health.github_project === null || health.github_project === undefined ? 'no board' : `board ${health.github_project}`} for ${name}, not ${board}: set its GITHUB_PROJECT line in .env on the VPS to ${board}, then run docker compose up -d.`);
  return { code: 0, lines };
}

/** Checks that the service knows `settings.token` as the token of `name`, sending it only in the Authorization header. */
export async function checkRegistration({ name, board, settings, timeoutMs = HEALTH_TIMEOUT_MS }) {
  const service = connect(settings);
  if (!service.configured) return { code: 1, lines: [unsetLine(service.unset)] };
  let health;
  try {
    health = await service.health({ timeoutMs });
  } catch (error) {
    if (!(error instanceof ServiceError)) throw error;
    if (NO_ANSWER(error.status)) return { code: 2, lines: [`The service did not answer at ${service.url}.`] };
    health = {};
  }
  if (health.project === name) return registered(name, board, health);
  if (typeof health.project === 'string' && health.project !== '') return { code: 1, lines: [`This token is not ${name}'s.`] };
  return { code: 1, lines: [`${name} is not registered, or this token is wrong.`] };
}
