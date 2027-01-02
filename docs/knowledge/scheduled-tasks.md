# Scheduled tasks outside the repository

Some tasks run on a schedule in the owner's cloud account, not in this repository, so no file here
defines them. This page lists them. What runs inside the application and in GitHub is generated,
in [`docs/reference/jobs.md`](../reference/jobs.md) (build it with `npm run docs:generate`).

**This page is written by hand and updated by hand whenever one of these tasks changes.** The
schedules themselves are set in the owner's account to match the file named below. It holds no task identifiers, prompt
text, secrets or personal details: the repository is public.

## The scout and the daily publishing run

Their order, times and rules are in [`intelligence/scheduled-run.md`](../../intelligence/scheduled-run.md)
and, for the second, [`daily-publishing.md`](../../intelligence/daily-publishing.md), and each schedule's prompt only points there. Where a prompt and the file differ, the file wins.

- **The scout** reads a fresh checkout of `main` and the sources, drafts accepted items through the
  site's connector, looks again at what is due on the site's follow-ups list (#2284), and saves a
  report in the site's run log. It publishes nothing and opens no issue
  or pull request. Its schedule may also hold a temporary watch item set by the owner.
- **The daily publishing run** (#2185) is off until #2202 is done. Once on, it makes the missing pictures, has each item judged by an agent that
  had no part in it, publishes what is routine, checks it live and reports in the same run log. Besides
  the connector it needs GitHub, for the pictures' pull request and the issue that says the chain has
  stopped. Its limits are in `publishing` in `intelligence/pipeline.yaml`
  ([decision 0032](../architecture/decisions/0032-standing-permission-daily-run.md)).
- **Both** notify the owner only about something that needs him, and never ask for an approval.

## Not covered here

- The server's own cron job (the daily data backup) is installed by `ops/install-cron.sh`, so it is
  in the repository and on the generated jobs page.
- The pipeline settings in `intelligence/pipeline.yaml` state a daily schedule, shown on the jobs
  page. What starts a run from it, and where, is not recorded here, because it has not been
  confirmed for this page.
