// What the registration hands the owner: the add-project block with the board's real number, or none for a kit whose board the setup does not make, and the owner's steps around it in plain words.

import { addProjectLines, blockName } from '../../build/render/add-project.mjs';
import { stepsOf } from '../install/steps.mjs';

/** The spec with `number` as its board, so the block names the setup's board. */
const onBoard = (spec, number) => ({ ...spec, project: { ...spec.project, board: { ...spec.project.board, number } } });

export const projectName = (spec) => blockName(spec.project.name, spec.project.repository);

/** The add-project block of the project on board `number`, none for a kit whose board the setup does not make, for the owner to paste on the VPS. */
export const registrationBlock = (spec, number) => addProjectLines(onBoard(spec, number), stepsOf(spec).board);

/** The owner's steps of the registration, in order, naming the variables and never a value. */
export function ownerSteps(spec) {
  const name = projectName(spec);
  const { repository } = spec.project;
  const { urlVariable, tokenVariable } = spec.service;
  return [
    `1. Make the bot of ${name}: in Telegram open @BotFather, send /newbot, and give the bot a name and a username that ends in bot. BotFather answers with the bot's token; keep it for the first prompt of register.sh and paste it nowhere else. Then open the new bot and press Start, so that it may write to you.`,
    `2. Make a GitHub token for ${repository} alone: on GitHub open Settings, Developer settings, Personal access tokens, Fine-grained tokens, and Generate new token. Choose ${repository.split('/')[0]} as its resource owner; under Repository access choose Only select repositories and pick ${repository} alone; under Repository permissions give Contents read and write and Pull requests read. Keep it for the second prompt of register.sh and paste it nowhere else.`,
    '3. On the VPS of the autopilot service, paste the block above in `~/autopilot/deploy`; it asks for the two tokens at prompts that do not show what is typed.',
    `4. Show the project's token there with the \`token.sh\` line, and set two variables for your own account on this machine (on Windows: Start, "Edit environment variables for your account", New): \`${urlVariable}\` to the address of the service and \`${tokenVariable}\` to the value after = in the line \`token.sh\` showed. Type the token only there, never into a chat.`,
    '5. Log the new bot out of the cloud once with the `cloud-logout` line, then run `docker compose up -d`.',
    `6. Send the new bot /help: it answers at once. Then the creator runs this check again until it answers \`registered: ${name}\`.`,
  ];
}
