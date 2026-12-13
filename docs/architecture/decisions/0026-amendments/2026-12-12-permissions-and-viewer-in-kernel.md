# Permissions and the viewer are built in the kernel

- **Date:** 2026-12-12
- **Issues and PRs:** #1857

The permission rules and the viewer are built in the kernel (#1857, within the decisions of 1.8): `permissions.ts` and `viewer.ts` hold what each role may do, the adapter kit's role checks answer through them, and the design system and Accounts no longer import the adapter kit for a role check; §3.2 says so.
