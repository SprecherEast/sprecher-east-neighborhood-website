# Project facts: environment variables

Part of the [project facts](../project.md), split by topic so a task loads only the part its files need.

## Env Vars (all secrets go in `.env.local`, never commit)

| Var                                                                                       | Purpose                                                                                                                                      |
| ----------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `PAYLOAD_SECRET`                                                                          | Payload JWT signing (32+ random chars)                                                                                                       |
| `DATABASE_URI`                                                                            | `file:./data/payload.db`                                                                                                                     |
| `NEXT_PUBLIC_SERVER_URL`                                                                  | `http://localhost:3000` (dev) or production URL                                                                                              |
| `PREVIEW_SECRET`                                                                          | Draft preview URL signing                                                                                                                    |
| `SITE_TIMEZONE`                                                                           | IANA timezone for dates (default: `America/Chicago`)                                                                                         |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`                                  | Robot check on public forms; set both, then rebuild (deploy needs both unless `ALLOW_NO_ROBOT_CHECK`)                                        |
| `NEXT_PUBLIC_UMAMI_WEBSITE_ID`                                                            | The site's ID in Umami (public); the visit counter loads only when set, then rebuild (redeploy); a value that is not a UUID stops the deploy |
| `TURNSTILE_ALLOWED_HOSTNAMES`                                                             | Extra hostnames a Turnstile token may come from (optional)                                                                                   |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM_ADDRESS`, `SMTP_FROM_NAME` | Outgoing email; unset `SMTP_HOST` logs emails instead                                                                                        |
| `CONTACT_NOTIFY_EMAIL`, `CONTACT_EMAIL_FROM`                                              | Used by the seed only, for the contact form's owner notification                                                                             |
| `GITHUB_READ_TOKEN`, `ROADMAP_GITHUB_REPO`                                                | Plan page (optional): a read-only GitHub token lifts the 60 reads an hour limit; the repo to read (`owner/name`, default this one)           |
| `SEED_PASSWORD`                                                                           | Seed only: the demo user's password (random when unset)                                                                                      |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`                                                | Google sign-in (#188); on only when both are set                                                                                             |
| `PASSKEYS_ENABLED`                                                                        | Passkeys (#1313, decision 0021): on only when exactly `true`; off by default. Needs an https `NEXT_PUBLIC_SERVER_URL` on a domain name       |

System-level env vars (not in .env.local):

| Var                 | Purpose                                        |
| ------------------- | ---------------------------------------------- |
| `HOSTINGER_API_KEY` | Hostinger API for VPS snapshots and management |
