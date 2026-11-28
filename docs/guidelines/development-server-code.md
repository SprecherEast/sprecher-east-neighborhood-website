# Development: saving, validating and failing

Part of the [development principles](development.md), split by topic so a task loads only the part its files need. The principles every code change meets (the ladder, SOLID, configuration, types, DRY, fixing what you touch, dependencies) are in [`development.md`](development.md); the rules here bind the same way.

## Persist Before Side Effects

When handling user-submitted data, save it to the database before triggering side effects like sending emails, calling external APIs, or publishing messages. Side effects can fail — data loss is permanent.

The pattern: validate → persist → notify → respond. Payload's `afterChange` hooks enforce this naturally.

## Validate at Boundaries

All external input (API requests, form submissions, webhook payloads, URL parameters) must be validated at the point of entry. Use schema validation when the framework provides it (Payload collections have built-in field validation). Never rely on client-side validation alone.

## Fail Explicitly

In production, operations should either succeed or fail clearly. Never return a success response when the operation didn't complete. Never silently swallow errors in production — log them and return an appropriate error status.

In development, failures should be visible and informative (console warnings, fallback UI with explanation).
