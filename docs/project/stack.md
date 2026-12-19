# Project facts: stack

Part of the [project facts](../project.md), split by topic so a task loads only the part its files need.

## Current Stack

- **Framework**: Next.js 16 (App Router, TypeScript; Turbopack builds), React 19.2
- **CSS**: Tailwind CSS v4. Design tokens: the contract in `src/platform/theme/tokens.ts`, values in `src/themes/default/theme.css`, Tailwind mapping in `src/platform/theme/tailwind.css` (#146)
- **CMS**: Payload CMS v3 Website Template at `/admin` (self-hosted, SQLite `data/payload.db`). Editors can schedule a page, post or event to publish or unpublish: Payload's jobs queue runs it inside the app every minute (`jobs.autoRun`), and pages re-render at most every 10 minutes, so visitors see it within 10 minutes (decision 0011, #141)
- **Auth**: Payload native auth (Users collection with `auth: true`); roles `admin`, `editor`, `guest` (the default for new accounts), `resident` (a verified neighbour) and `agent` (#336, #520); the first account on an empty database is an `admin` (#354). Pages and server actions ask `src/modules/accounts/` who is signed in (`getCurrentUser`, `requireUser`, `requireRole`); sign-in (Payload's own `login`, with the session cookie set through the kernel's web request port, #1899), sign-out, password changes and forgot/reset password (Payload's `forgotPassword` and `resetPassword`, with a branded email linking to `/reset-password`, #269) are its server actions. Forgot password runs only from the site's page, behind the robot check and per-connection and site-wide limits, and Payload sends the email after the answer, so the time doesn't show whether an account exists (#282); Payload's REST and GraphQL forgot password answer 403, and `/admin/forgot` redirects to `/forgot-password`. Neighbours sign up on `/sign-up` (as guests) (linked from the header, the mobile menu and `/login` (#296), and offered on `/confirm-email` after a contact sender confirms) through Payload's `create` with `auth.verify`: the branded verification email links to `/verify-account`, and an unverified account can't sign in or get a reset email (#187). Verifying takes the Confirm button and the robot check on that page; Payload's REST verify answers 403, its GraphQL verify mutation is refused, and `/admin/users/verify/<token>` redirects to `/verify-account` (#303). Signing up again with an unverified account's email sends a new link, at most 3 times per 3 hours, counted on the account; a resent link asks the person to choose the password on `/verify-account` before the account opens, so a password from an earlier sign-up never activates (#289). A confirmation or verification link opened again after it was used says the email or account is already confirmed, with no Confirm button: both pages read the link's state when they open, changing nothing (#391). Google sign-in (#188, decision 0020) runs through `/auth/google` and its callback, with `openid-client`, on Payload's own session and cookie; it is on only when its keys are set. The identity is Google's subject (`googleSub`), never the email: a new Google address gets a verified `guest` account, and an account is never linked by its email. A sign-in lasts two hours (Payload's default `tokenExpiration`); ticking "Keep me signed in" on `/login` makes it last 7 days, then the person signs in again (#587)
- **Email**: `@payloadcms/email-nodemailer` over SMTP (Mailgun in production); logs to the console when `SMTP_HOST` is unset. Email addresses typed into public forms are confirmed by link (`src/modules/verification/`, #183): the link opens a page whose Confirm button also passes the robot check, so mail scanners that open the link confirm nothing (#303); a contact message's emails go out only once its sender confirms (#287). Unconfirmed messages and addresses are deleted after 48 hours, and a confirmed sender's contact data 12 months after their last message, by hourly tasks in Payload's jobs queue that run inside the app (`jobs.autoRun`, decision 0010)
- **Spam protection**: Cloudflare Turnstile on public forms and on the Confirm buttons of `/confirm-email` and `/verify-account`, plus size and rate limits (decision records in `docs/architecture/decisions/`)
- **Rich Text**: Lexical editor with slash menu, toolbars, inline images, and custom blocks
- **Icons**: Lucide React
- **Payload docs for agents**: https://payloadcms.com/llms-full.txt (the whole Payload documentation in one file)
- **Hosting**: Hostinger VPS (Ubuntu 24.04, PM2 + Caddy)

## Design Tokens

Colors, radius and dark-mode values are tokens: named in `src/platform/theme/tokens.ts`, valued in
`src/themes/default/theme.css`, and checked against the contract and WCAG AA by
`src/platform/theme/themes.test.ts` (decisions 0006 and 0012). The table of
light and dark values is in [`guidelines/nextjs-tailwind.md`](../guidelines/nextjs-tailwind.md#design-tokens).

## Payload CMS Plugins

| Plugin       | Package                           | Purpose                                                    |
| ------------ | --------------------------------- | ---------------------------------------------------------- |
| Form Builder | `@payloadcms/plugin-form-builder` | Admin-configurable forms with submissions + email          |
| SEO          | `@payloadcms/plugin-seo`          | Meta title, description, OG image per content              |
| Search       | `@payloadcms/plugin-search`       | Indexed search collection for fast queries                 |
| Redirects    | `@payloadcms/plugin-redirects`    | URL redirect management for SEO                            |
| Nested Docs  | `@payloadcms/plugin-nested-docs`  | Parent/child hierarchy with breadcrumbs                    |
| MCP          | `@payloadcms/plugin-mcp`          | Agent access at `/api/mcp` with admin-made API keys (#336) |

## Local Dev Setup

```bash
npm install
cp .env.local.example .env.local   # fill in secrets (see Env Vars below)
npm run dev                         # → http://localhost:3000
# Visit /admin for first-time Payload admin setup (the first account created there is the admin)
```
