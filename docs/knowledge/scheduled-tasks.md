# Scheduled tasks outside the repository

Some tasks run on a schedule in the owner's cloud account, not in this repository, so no file here
defines them. This page lists them. What runs inside the application and in GitHub is generated,
in [`docs/reference/jobs.md`](../reference/jobs.md) (build it with `npm run docs:generate`).

**This page is written by hand and updated by hand whenever one of these tasks changes.** The
facts below were read from the owner's account on 2026-11-24, except the Instructions bullet,
which describes the schedule from the moment its prompt is repointed at the file (tracked on
[#1517](https://github.com/SprecherEast/sprecher-east-neighborhood-website/issues/1517)). It holds no task identifiers, prompt
text, secrets or personal details: the repository is public.

## Weekday neighborhood scout

- **Runs:** on weekdays, in the early evening, Central time.
- **Instructions:** the schedule's prompt only says to check out `main` and follow
  [`intelligence/scheduled-run.md`](../../intelligence/scheduled-run.md), plus one temporary watch
  item set by the owner, which is stored in the schedule, not in the repository. The file holds the
  run rules: what to set up and read first, how to run the stages by hand, fetching, what the scout
  writes, duplicates, the review of each draft, watch items, the report layout, saving the report and when to notify the owner. Where the prompt
  and the file differ, the file wins, except that the rule on what the scout writes always holds.
- **What it reads:** a fresh read-only checkout of `main`: the pipeline's settings and
  instructions (the README, `pipeline.yaml`, coverage, area, sources, images, the schemas and the
  stage prompts). If `pipeline.yaml` has the pipeline disabled, it stops, writes a report
  with only the run header saying so, and notifies the owner. It drafts accepted items
  through the connector itself instead of the runner's submit code, and lists them in the report. It judges duplicates from the live site and other public pages. It never calls the City's
  address locator, so it does not test addresses against the boundary and says so in the report.
- **May not:** write anything beyond its report saved in its own run in the site's run log
  (#1698), the one push notification to the owner, and a draft of each accepted item through the
  connector's suggestion tool (the owner's decision on #1973). It never calls the tools that act on
  the owner's word (publish, take back, revise, place pictures), opens no issue or pull request and
  publishes nothing; what goes live is the site publisher's decision
  ([automatic publishing](../../intelligence/README.md#automatic-publishing)).
- **Patterns:** it reads its own last runs' reports from the run log (read only, at most 14) and
  adds a short section for the owner on what came up in at least two runs, never a post
  ([`prompts/patterns.md`](../../intelligence/prompts/patterns.md), #1854).
- **Review:** right after filing each draft, it starts a separate agent that had no part in it,
  which judges the draft's links, rules, content and picture and returns one stage per check. The
  verdicts and a line per link go in the report; they are never sent with the draft, so nothing
  publishes when it is filed ([`prompts/review.md`](../../intelligence/prompts/review.md), #1975).
- **Ends with:** a report for the owner, listing the drafts it filed, what the site's publisher put
  live or held since the last run (#1977), and what needs him, in the
  layout the file sets, saved in the run log, where any session reads it through the connector for
  90 days, or for good when something it led to is published. A push notification goes out only when the run found something to know
  now, could not read its sources, or found the pipeline disabled.

## Not covered here

- The server's own cron job (the daily data backup) is installed by `ops/install-cron.sh`, so it is
  in the repository and on the generated jobs page.
- The pipeline settings in `intelligence/pipeline.yaml` state a daily schedule, shown on the jobs
  page. What starts a run from it, and where, is not recorded here, because it has not been
  confirmed for this page.
