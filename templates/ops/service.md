# The autopilot service

The autopilot service lives in its own repository, [Iskandarus/autopilot](https://github.com/Iskandarus/autopilot); its description is [docs/service.md](https://github.com/Iskandarus/autopilot/blob/main/docs/service.md).

{{#if owner.bot}}
This project reaches it with two environment variables of the machine that runs the autopilot{{#if kit.own.config}}, named in `service` of `autopilot.config.json`{{/if}}:

- `{{service.urlVariable}}` - the address of the service.
- `{{service.tokenVariable}}` - the token of this project in the service. It is a secret: the owner sets it, and an agent uses it only as `$NAME` and never prints it.

{{#if kit.own.queue}}The `roadmap` MCP server of `.mcp.json` reads and reorders the roadmap with the same two variables. {{/if}}The owner registers the project in the service by the add-project block in the pull request that proposed this team, which the service's docs describe; the project's own token then checks it with `check.sh` of the service's `scripts/add-project/`. The bot, its token and the GitHub token are made by the owner and never pass through the chat.
{{else}}
The owner wants questions in the chat, so this project is not registered in the service: the {{#if kit.own.status}}board and the kit work{{else}}kit works{{/if}} without it, and nothing reaches a bot. {{#if kit.own.config}}`service` of `autopilot.config.json` names the variables `{{service.urlVariable}}` and `{{service.tokenVariable}}` it would use, so a later registration changes no file.{{else}}The variables it would use are `{{service.urlVariable}}` and `{{service.tokenVariable}}`.{{/if}}
{{/if}}
