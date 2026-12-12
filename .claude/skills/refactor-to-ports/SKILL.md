---
name: refactor-to-ports
description: Moves an existing business area onto its own ports so its core (domain/ and application/) no longer depends on Payload, Next.js or React. Covers planning the steps from the area's map findings, keeping behavior the same, the port in the core's words, a Payload adapter and an in-memory fake held to one contract suite, binding in server.ts, switching the area's lint rules on, and small reviewable pull requests. Use when refactoring an area onto its storage port or a shared trait, clearing an area's L3, L4, L12, D2 or D3 findings as a whole, or planning that work. For new code in an area, or a single lint or map finding, use write-code.
---

# refactor-to-ports (pointer)

The canonical, tool-agnostic version of this skill lives in
[`.agents/skills/refactor-to-ports/SKILL.md`](../../../.agents/skills/refactor-to-ports/SKILL.md).
Read that file now and follow it exactly. This copy exists only so Claude Code discovers the
skill; do not add instructions here.
