# 0034: The homepage opens on one photo; a carousel waits until it is needed

- **Date:** 2027-01-01
- **Status:** Accepted for the direction. The look is open: it waits for the owner's answer on a
  picture of the new page, and again on the built page before it goes live.
- **Issues and PRs:** #2281 (this record). The redesign gets its own issue once the owner approves
  the look.

## Context

Summary of the owner's direction (2027-01-01, voice call, recorded on #2281): the homepage should
look clean, established and professional. Its opening photo is dark and cloudy and shows only a
small part of the neighborhood. He first liked a carousel (one picture after another, each with its
own message), then agreed to leave it out until there is a need for it.

What is known about carousels:

- On a university's homepage, about 1% of visitors clicked the carousel, and 84% of those clicks
  went to the first slide. On four other sites of the same university the first slide got about 40%
  to 62% of the clicks. The one that moved by itself spread its clicks most evenly and was clicked
  most, by 8.8% of visitors ([Erik Runyon, 2013](https://erikrunyon.com/2013/01/carousel-stats/)).
  The numbers are old and count clicks, not looks, so they show a tendency, not a figure for this
  site.
- Yale's guidance warns against slides that move by themselves: they are hard for people who read or
  click slowly, and are easily taken for ads and skipped
  ([Yale Usability](https://usability.yale.edu/usability-best-practices/hero-imagescarousels)).

## What we considered

- **A carousel now:** room for several messages, but most clicks go to the first, and it adds
  code, weight and accessibility work to the page that should open fastest. Not chosen for now.
- **One photo, with the other messages lower on the page:** every visitor can scroll to them, and
  nothing moves. Chosen.

## Decision

1. **The homepage opens on one strong, bright photo** that shows the neighborhood as a whole. It
   follows the [photo rules](../../guidelines/images.md#photos) like any other.
2. **No carousel until one is needed:** when there are several messages of equal weight that the
   page below can't carry. Whoever proposes one says which messages, and the owner decides.
3. **If one is needed,** it is chosen by
   [the ladder](../../guidelines/development.md#native-first-then-plugins-then-our-code), works by
   touch and keyboard at every width, and does not move by itself: more clicks don't outweigh
   shutting out slower readers.

**Still open:** the layout, buttons and colors. The current ones are a starting point, not a
requirement.

## Consequences

- **Easier:** a faster, calmer first screen, and one photo to choose well.
- **Harder:** the page has one opening message at a time, so news and events have to be easy to find
  right below it.

## Links

- Photos: [decision 0033](0033-real-neighborhood-photos.md)
- Components loaded only where used: [decision 0028](0028-load-heavy-client-parts-where-used.md)
