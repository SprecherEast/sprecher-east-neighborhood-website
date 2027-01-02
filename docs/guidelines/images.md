# Images on the site

The starting page for anyone, person or AI agent, who adds, makes, edits or places an image. Find
your image in the table, then follow its rules in order. Each rule has one home; this page links to
the ones that live elsewhere.

## Start here

| Your image                                           | Follow                                                                                                                                                                 |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A photo we took, or a neighbor gave us               | [Photos](#photos), all three steps                                                                                                                                     |
| A photo from somewhere else                          | [Its license and credit](../../intelligence/images.md) first, then [Photos](#photos)                                                                                   |
| A photo inside an article                            | [Photos](#photos); the item's own illustration stays its main picture                                                                                                  |
| A faded photo behind a page                          | [Photos](#photos), then rule 14 [below](#images-made-for-the-site); what today's parts can do is in [photo surfaces](../../src/platform/ui/photo-surfaces/README.md)   |
| The homepage's opening photo                         | [Photos](#photos), then [decision 0034](../architecture/decisions/0034-homepage-opens-on-one-photo.md) and [heroes and images](frontend-patterns/heroes-and-images.md) |
| An illustration for a post or an event, or a graphic | [Images made for the site](#images-made-for-the-site), with the [`make-illustration`](../../.agents/skills/make-illustration/SKILL.md) skill                           |
| The size, sharpness or weight of what a visitor gets | `src/imageQualities.js` and `next.config.js` (the copies sent to a screen), `src/platform/payload/media.ts` (the sizes made on upload)                                 |

Why the photo rules are what they are:
[decision 0033](../architecture/decisions/0033-real-neighborhood-photos.md).

## Photos

For every real photo on the site. Summary of the owner's direction (2027-01-01, voice call, recorded
on #2281): real pictures of the neighborhood make the site feel like home, as long as they respect
the people who live here and are placed with a purpose.

### 1. Before it is uploaded

The media library and this repository are both public, and whatever is in the uploaded file stays in
it, so everything private is gone **before** the upload. Showing a photo small, or cropping it on
the page, hides nothing: anyone can open the file itself.

- **Keep the original.** The photo as it came from the camera is never overwritten, shrunk or
  deleted. Work on a copy. The original stays in private storage, never in the library or the
  repository.
- **Nobody recognizable without their permission.** Choose a photo with no people, or crop them out.
  If people must stay, they are so small in the picture that no face can be made out in the uploaded
  file, however far someone zooms in. A child is never recognizable.
- **Nothing that identifies a home or a person.** Remove house numbers, license plates, names and
  anything else that points to someone. If it can't be removed cleanly, use another photo.
- **No location data.** Strip the metadata from the copy; phones and drones write the exact spot
  into the file.
- **Edit honestly.** Straighten, crop, and remove what identifies someone. Never change what the
  place looks like ([editorial integrity](editorial-integrity.md)).
- **Upload the copy as a full-quality JPEG.** Don't shrink or compress it to save space: the site
  makes the copies for each screen itself. Payload stores a JPEG exactly as it is, but compresses a
  WebP again on the way in, so a photo isn't uploaded as WebP. Cropping in the site's editor saves
  the file again too, so crop before the upload.
- **What a visitor gets looks crisp on a 1920 x 1080 screen.** That is the goal for the site's
  settings; detail beyond it can be compressed away.

### 2. Choosing it

- **It shows what the page is about.** The same place and the same season: a page on a park shows
  that park, a page on winter shows winter. A photo that only looks nice is not a reason to use it.
  For a subject that isn't tied to one place,
  [the closest to home wins](../../intelligence/images.md#it-must-show-the-topic-as-close-to-home-as-possible).
- **It looks good:** level, sharp, well lit, one clear subject
  ([how to judge it](../../intelligence/images.md#it-must-look-good)).
- **No duplicates.** Compare it with the other photos in hand, the media library and the pictures
  already on the site. Of several near-identical shots, the best one is used and the rest stay out
  of the library.
- **One photo, one place.** A photo used on one page isn't used again on another. An item's card and
  link preview count as the same place as its page.

### 3. Using it

- **In an article:** real photos can sit inside an open article, next to the words they show. They
  add to the item's own illustration and never replace it, unless the owner says so.
- **As a backdrop:** subtle, with a crop chosen on purpose so the photo's shapes support the design
  around it, never a photo dropped in to fill a space. Rule 14 [below](#images-made-for-the-site)
  is the full rule.
- **A new look is agreed first.** The owner sees one finished sample of a new way to show photos
  before it is used on other pages.
- **Words for people who can't see it.** A photo in an article has alt text that says what it shows;
  a backdrop is decoration and has an empty one.
- **Credit the photographer.** Inside an article only the caption shows, so a credit the license asks
  for goes [in the caption](../../intelligence/images.md#credit-it).
- **Check it where it is shown,** on a phone and a desktop, in light and dark, before and after it
  is published.

An AI agent puts a photo into a post or an event the same way as an illustration: from the approved
library, as "Where an agent's pictures come from" says [below](#images-made-for-the-site). The first
picture in its list becomes the cover, so the item's illustration comes first. It can't place a
backdrop or the homepage's photo that way.

## Images made for the site

Applies to every illustration, graphic or edited picture we make and publish, whether it ships in
a code change or goes into the CMS. Summary of the owner's direction (2026-11-07, recorded on #812):
the review below happens before anything is published and again on the live page, and an image that
fails it is fixed, not published with a note. The checks come from the baseline in [UI/UX design](ui-ux-design.md#symmetry-and-alignment), applied to a
picture.

Summary of the owner's direction on illustrations for posts and events (2026-11-10, Claude session,
voice, confirmed in text, recorded on #1000): plain scenes were not enough. An illustration is
informative and engaging before anyone opens the item, so rules 5 to 9 add facts, real detail and a
text panel to the checks above.

**Where an agent's pictures come from.** Summary of the owner's decision (2026-12-02, Claude Duet
chat, recorded on #1671), which replaces "media upload not yet" from November (#552, #1488): an
agent never uploads a picture or fetches one from a link. It picks from the approved library in
`src/modules/agents/pictures/`, and a picture joins that library only through a reviewed pull
request, so it passes the checks below before any agent can use it
([agent access](../architecture/agent-access.md#pictures-on-the-owners-word-setpictures)). Every event and post is published with its own
illustration in place, never the category's default picture
([how an agent publishes](content-marketing.md#how-an-agent-publishes)).

1. **Keep clear what the layout draws over the image.** Find the component that overlays it (a date
   badge, a title, a gradient) and leave that area empty; put text where the overlay isn't. Read the
   component for the position, don't assume. Only an event's picture has a date badge over it, in
   the top-left corner, on its card and on its page (`DateBadge`, #1829), so an event picture keeps
   that corner empty by composing around it: the subject
   fills the centre at full size and only the corner stays clear, never the whole scene shrunk away
   from it (the owner's direction, 2026-12-08, chat). A post card puts nothing over its
   picture, so a post picture uses the whole canvas and leaves no space unused for a badge it
   doesn't have.
2. **Legible at the size it is shown.** Look at it at the card size on a phone, not only full size.
   Text that can't be read there is removed or made larger; labels never collide or hide each other.
3. **Say each thing once.** No text that repeats the title, the card's own text or the date badge,
   and the panel in rule 5 never does either.
4. **Everything earns its place.** Each element helps a neighbor recognise the subject (the real
   place, its name or sign, the people involved) or carries a fact. Delete decoration that adds no
   information.
5. **Informative before it is opened.** An illustration for a post or an event carries the few facts
   a neighbor needs that the card does not already show (what it costs, who it is for, what to
   bring, how to take part, as the subject calls for) in a text panel on the right side of the
   image, in type large enough to read at card size. It is written short: a title of a few words
   that names the subject, then a few bullets, each one fact as a short phrase, not a sentence.
   When something is still undecided, the last bullet says so. If the card already shows
   everything, the panel says less, not more. The news scenes in `scripts/illustrations/scenes/`
   are the model.
6. **The panel matches the site's style.** Square corners and the site's muted palette, never a
   pill or a bright badge look. It sits on the right, which also keeps an event picture's top-left
   clear (rule 1).
7. **Match the real thing.** A named place, sign or building looks like it, and the scene shows
   details that fit the real place and subject, not a generic scene. It stays inside one setting
   and doesn't mix unrelated ones.
8. **Safety subjects show the official response, calmly.** Show what neighbors would see the
   authorities do (tape, markers, an officer, as the subject calls for). Never a weapon, an injury,
   or a person who could be taken for a real one.
9. **Alt text includes the panel's words.** The panel's text is information, so the alt text states
   it along with what the scene shows, for people who can't see the image.
10. **Same style as the rest.** Follow the existing illustrations' palette, outline and type.
11. **Review, then publish, then check live.** Preview the finished file, fix what the checks above
    find, publish, and open the live page at phone width and desktop width to confirm.
12. **A picture that carries text is shown whole.** A post or event page shows its picture whole,
    never cropped, at the top of the article, so the text in it stays readable at every width. A
    cropping band behind a title can't promise that: it shows a different part of the picture at
    each width, and a focal point only chooses which part.
13. **The article picture is sized by the screen.** It fills the column above
    the text on a phone, takes about half the column beside the text on a tablet and about a third on
    a desktop, so it never pushes the article down. Its sizes come from the shared figure, never from
    a width typed on a page. It has no Enlarge button and opens no dialog, so the picture starts where
    the text does and is designed to stay readable at its shown size (the owner's decisions,
    2026-11-10, recorded on #1023, and 2026-11-11, recorded on #1055, Claude Code sessions).
14. **A backdrop belongs to the whole page.** A backdrop photo runs behind the page from top to
    bottom, faded, never confined to one band. The theme's background color lies over it as a
    scrim: solid where text is dense, so the text reads as it would on a plain page in light and
    in dark, and thinner where there is little or no text, which is where the photo shows. Text,
    buttons and cards never sit straight on the photo, and the scrim comes from the theme, never
    adjusted per photo. The crop is chosen on purpose for each screen size (phone, tablet,
    desktop), so the part of the photo worth seeing falls where the layout leaves room and its
    shapes and lines work with the text, buttons and blocks around it. Each crop is checked at
    every width, in both themes, before it is published. A photo that cannot do this is not used
    as a backdrop, and neither is a photo showing identifiable people. Where a backdrop still
    shows only behind a title, that is older work to replace, not a pattern to copy.

Summary of the owner's direction on how illustrations are made (2026-11-14, Claude Code session,
recorded on #1027): the principles below were settled by drawing and reviewing a full set, and are
made once, in the shared generator ([`scripts/illustrations/`](../../scripts/illustrations/README.md),
used through the [`make-illustration`](../../.agents/skills/make-illustration/SKILL.md) skill).

15. **The panel stays large.** Its width and its type sizes are fixed named settings in the
    generator, never changed for one picture. Text that does not fit is a reason to rethink the
    scene or the panel's lines, never to shrink the type.
16. **A published panel keeps its wording.** How short a panel is gets decided when it is written
    (rule 5). Once the item is published, every line and every bullet is kept, never trimmed,
    shortened or renamed to make a picture fit. A redraw restores the text from the live item
    rather than rewording it; the review checks each bullet against the published text.
17. **The panel carries the facts and the scene makes the subject recognizable.** The scene does
    not repeat the panel's facts as labels.
18. **Draw what the story needs, not a map.** Show the thing a neighbor should picture (an object,
    an action, the layout that matters), with its parts large enough to read at card size. When a
    concept does not read at that size, change the concept instead of adjusting details.
19. **Believable scale and substance.** Buildings are larger than people, and vehicles, people and
    bicycles are solid, shaped and sit on the ground in the right direction, never flat or paper
    thin. What a place carries (a road's lanes, a building's parts) matches the real place.
20. **Real subjects are reused exactly.** A subject with an agreed illustration keeps that exact
    outline in every picture. Anything the owner supplies (a photo, an aerial) is traced faithfully.
    When nothing is supplied, find photographs yourself (rule 29) and invent no named landmark; do
    not stop to ask for a photo. Mockups come first, and a look is agreed before the
    finals are made.
21. **An approved picture stays as approved.** A later request changes only what was asked.
22. **Finish check at card size.** Look at every final at the size the card shows it, with
    whatever its own card overlays left empty (an event's badge corner), before it is published.

Summary of the owner's direction on pictures that carry meaning (2026-11-26, chat, recorded on #1561):
pictures that repeat one stock scene say nothing without their panel, so the rules below are
checked by the generator and in the author's written critique before anyone sees a picture.

23. **The scene shows the subject.** With the panel hidden, a neighbor can say what the item is
    about. Each scene has one focal subject drawn large, taken from the item itself, not generic
    people on a street. It is one subject in one place a person could really come across: things the
    item mentions that would never stand together are never put side by side in one scene (the
    owner's direction, 2026-12-28, voice, recorded on #2185). A subject the post names is the real
    place, kept as an agreed outline; a kind of project or event is one the
    source documents, never an invented one, with the source named in the scene's comment.
24. **One real-world scale.** People, vehicles, buildings and objects in a scene share one scale, and
    buildings are larger than people. The generator fails a scene whose parts cannot all be true to
    life at once.
25. **Composed in the frame.** Nothing touches or crowds an edge, the content is balanced with no
    large empty band (a label does not fill it), the subject fills the frame (the camera moves
    closer, the scale stays true), and the corner a card covers stays clear. Nothing reads as an
    enclosure or barrier unless the subject is one, and a decorative object never sits over a
    subject: a date belongs on a notice that exists in life, or in the panel.
26. **A layout of its own.** A new scene does not repeat another scene's composition unless it
    draws the same place. Parts are shared; compositions are not.
27. **Critique first.** The author renders at card size and at phone width, answers rules 23 to 26
    and 28 in writing, and fixes what fails before the owner sees it. The owner sees every mockup,
    and the look is agreed before the final is made; a new subject is mocked up with two concepts.
    For a routine item that publishes itself (the owner's decision, 2026-12-13, voice, #1973), a
    reviewer that had no part in the picture agrees the look in his place, so the item isn't held
    for him. It says first what the picture alone shows and what each element is for, then compares
    that with the item and its photographs; what it finds is redone and looked at afresh by a new
    reviewer until nothing is left ([how](../../.agents/skills/make-illustration/references/picture-review.md);
    the owner's direction, 2026-12-28, voice, recorded on #2185). Before the library pull request
    merges, it also judges the picture at card size and at phone and desktop widths, for an event
    with the date badge laid over its corner, against these rules and the rules of the item's own kind: the news scenes are the model for a post and
    an event alike (rule 5), and an event keeps its date badge fully visible over a clear corner
    (rule 1). For a new subject it picks the stronger of the two concepts, and an outline it passes
    counts as agreed under rule 20 until the owner asks for a redraw. The picture then joins the
    approved library through a pull request that changes only `src/modules/agents/pictures/` and
    `scripts/illustrations/`, merged when that review passes and the checks are green. The item's own
    review looks at it again, and it is placed and goes live in
    [the daily publishing run's order](../../intelligence/daily-publishing.md#the-order).
    A picture the reviewer is unsure of goes back to the chief of staff, who has it redone or a new
    concept drawn; its item stays a draft, and the owner isn't asked. Every picture for an item that is
    not routine goes to the owner as above.
28. **Text sits centred in its part.** The day on a calendar page, the word on a sign or board, the
    lettering on a building: centred in the area meant for it by the ink the font draws, with even
    clear space, never touching an edge or the header band. Place lettering stays readable at phone
    width. Parts draw such text only through
    `parts.text_in`, and the build fails text that is off centre or crowds its area (the owner's
    direction, 2026-11-27, chat, recorded on #1561).
29. **Familiar on sight.** Every illustration starts from several real photographs of its subject,
    whether a place, an event or an object, and the author records which ones and what each shows
    (the owner's direction, 2026-12-28, voice, recorded on #2185). When the subject has none yet, use
    its venue, its earlier years or the same kind of thing, and say so. Photographs are for looking,
    never copied into the site. Draw what neighbors will recognise when they meet it: the place's real shape, colours and sign with its real name in plain
    lettering, the event's own things, the act's kind of music and what it is touring with. A picture
    that gives that heads-up beats a generic one. A logo, brand mark, mascot or a real person's
    likeness is never drawn, because those belong to their owners: the real name in plain lettering
    and the true details stand in for them (the owner's direction, 2026-12-08, chat).
