# Reviewing a picture

For the reviewer of a finished picture, who had no part in making it. One agent makes, another
judges against clear criteria, and the work goes round until it passes
([evaluator-optimizer](https://www.anthropic.com/engineering/building-effective-agents)). Makers
praise their own work ([harness design](https://www.anthropic.com/engineering/harness-design-long-running-apps)),
so each round is a fresh agent. It gets the picture file first, and the item's text, the reference
photographs and any earlier findings only when a step asks for them.

Open the picture at full size and in enlarged parts, then at card size: a model misreads small
images ([vision limits](https://platform.claude.com/docs/en/build-with-claude/vision#limitations)).

1. **Describe it blind.** Cover the panel. Write what the scene shows, where it is and what is going
   on. Then name every element and what it is for. An element you can't name, or that has no reason
   to be there, is a finding.
2. **Could a person come across this?** One subject, in one place, at one moment, with everything in
   it belonging there. Things the item mentions, set side by side where nobody would ever see them
   together, fail here however well each is drawn. A no ends the review: it needs a **new concept**,
   not a repair.
3. **Ask small questions.** Now read the item. Turn it into yes-or-no questions, each about one
   thing, the ones others depend on first (is there a rink; are people skating on it; is it the
   park's own rink). Answer each from the picture alone, never from the text
   ([Davidsonian Scene Graph](https://arxiv.org/abs/2310.18235)). They support steps 2 and 5 and
   never replace them: models answering such questions lean towards yes
   ([a study of these metrics](https://arxiv.org/abs/2412.13989)), and a question nobody asked finds
   nothing.
4. **Compare with the photographs.** Shape, proportions, colors, materials, sign and setting against
   the photographs the author recorded. Name each difference a neighbor would notice.
5. **Judge six points,** each from the picture ([RULER](https://arxiv.org/abs/2609.25270)): the
   concept reads at once; its main parts are there; the forms are clear; the composition holds; the
   finish is clean, with no stray, broken or unfinished piece; the style is one, and the site's.
6. **Check the site's own rules** ([images](../../../../docs/guidelines/images.md)): the panel's
   facts against the item, the date badge for an event, and the picture on its card and page at
   phone and desktop widths.

**Two concepts for a new subject:** take each through steps 1 and 2, drop one that fails, and choose the one
whose subject you named sooner and more surely with the panel covered. If both fail, ask for new ones.

**A finding** names the place in the picture, what is wrong and the exact change that fixes it, so a
wrong diagnosis can be told from a fix the maker can't draw
([LEDGE](https://arxiv.org/abs/2611.20446)). **Pass** only with no finding left; never talk
yourself out of one. The verdict is `pass`, `fix`, `new concept` or `unsure`, with the answers to
steps 1 to 5.

**The maker** changes only what each finding names
([refining in steps](https://arxiv.org/abs/2601.15286) beat sampling many at once). When the same
fix fails twice, it draws a new concept.
