# Project facts

What the Sprecher East website runs on and how to work with it locally: stack, hosting,
environment variables, and known gotchas. It describes the system; the rules for changing it
are in [`AGENTS.md`](../AGENTS.md), and where code goes is in [`architecture/`](architecture/README.md).
Keep it current: a change that makes a line here wrong updates it in the same PR.

## Project Overview

Grassroots neighborhood website for Sprecher East (Madison, WI), live at https://sprechereast.com.
It is an unofficial, AI-assisted initiative (ground rules in [`AGENTS.md`](../AGENTS.md#ground-rules)).

**Repos:**

- Website (this repo, PUBLIC): `SprecherEast/sprecher-east-neighborhood-website` (the SprecherEast organization; moved from the owner's personal account)
- Strategy docs: `boulaajaj/sprecher-east-strategy` (PRIVATE, archived and read-only since #538; this repo is the source of truth)

## The rest, by topic

The facts are split so a task loads only the part its files need (the load map in
[`guidelines/README.md`](guidelines/README.md)). Open one by hand when your task needs it and it has
not loaded.

| Part                                                                  | Holds                                                                                                     |
| --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| [Stack](project/stack.md)                                             | Framework, styling, CMS, auth, email, spam protection, design tokens, Payload plugins, local setup        |
| [Tooling and checks](project/tooling.md)                              | Tests, unused and duplicate code, knowledge structure, system map data, the generated reference           |
| [Code map](project/code-map.md)                                       | The folder layout and the key files                                                                       |
| [Environment variables](project/environment.md)                       | Every variable, what it is for, and what is set at system level                                           |
| [Hosting](project/hosting.md)                                         | The VPS, process manager, web server, analytics, backups, CI/CD, developer site, domains, connected tools |
| [Gotchas in Payload and the CMS](project/gotchas-cms.md)              | Payload API and admin quirks, access and server-only code, cache tags, previews, agents and MCP           |
| [Gotchas in Next.js, sign-in and the deploy](project/gotchas-site.md) | Build and deploy behavior, the proxy, sign-in cookies, the site address, audit exceptions                 |
| [Gotchas with dates](project/gotchas-dates.md)                        | The site timezone and how day-only dates are made                                                         |
