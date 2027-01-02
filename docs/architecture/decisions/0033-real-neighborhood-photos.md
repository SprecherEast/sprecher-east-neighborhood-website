# 0033: Real neighborhood photos, private details removed before the upload

- **Date:** 2027-01-01
- **Status:** Accepted for the rules. The look of photos inside articles is open: it waits for the
  owner's answer on a finished sample.
- **Issues and PRs:** #2281 (this record), under #602 (photos from the owner). Related: #619
  (backdrops), #2278 (lighter copies). Adds to the backdrop rule of #1269 without changing it.

## Context

The site has few real pictures of the neighborhood. Summary of the owner's direction (2027-01-01,
voice call, recorded on #2281): it should feel like home, so he is sharing his own photos, taken on
the ground and from the air, through the seasons. Some are near-copies of each other, some show
house numbers, and some show people who were not asked.

Three facts shape the decision:

- **An uploaded file is public, whole.** Anyone may read the media library
  (`src/platform/payload/media.ts`), and the sizes made on upload are extra copies beside the file.
  Hiding something on the page, by showing the photo small or cropped, leaves it in the file.
- **The repository is public too,** and keeps every version of every file.
- **Payload stores a JPEG as it is but compresses a WebP again** on upload, because it passes every
  format that can be animated through `sharp`.

The written advice pulled the other way in places: shrink and compress a photo before uploading it,
and don't mind sharpness in a backdrop.

## What we considered

- **Hiding faces and numbers by how the page shows the photo:** nothing to edit, but the file still
  shows them to anyone who opens it. Not chosen.
- **Compressing photos before the upload:** lighter to store, but the detail is gone for good and a
  later, sharper use would need the photo again. Not chosen: `next/image` makes the copies for each
  screen from the stored file, and how heavy they are is a setting.
- **Photos in place of illustrations:** an illustration also carries the facts a neighbor needs on
  the card, which a photo can't. Not chosen: the two work together.
- **New pages for the photo rules:** one more place to look. Not chosen: the existing images
  guideline becomes the starting page.

## Decision

1. **Originals are kept.** The camera's file is never overwritten or deleted, and stays in private
   storage. The site gets a full-quality JPEG copy with the private details removed, and makes the
   copies for each screen itself. The goal for those is crisp at 1920 x 1080; detail beyond that can
   be compressed away. The settings that get there are #2278.
2. **Privacy comes before the upload,** in the file itself: no recognizable person without their
   permission, no house number or other detail that identifies someone, no location data.
3. **A photo is chosen for its page:** the same place and the same season, the best of its
   near-copies, used in one place only.
4. **Photos add to illustrations.** An open article may carry real photos; every post and event
   keeps its own illustration as its main picture, unless the owner says otherwise.
5. **Backdrops stay subtle and deliberate.** The crop is chosen to support the design around it. The
   rule from 2026-11-16 stands: one faded backdrop behind the whole page.

The rules to follow are in [images on the site](../../guidelines/images.md#photos); this record says
only why.

**Still open:** how photos look inside an article, and behind its title. The owner sees one finished
sample first. If the look he approves differs from the backdrop rule, that rule and this record
change in the same pull request. No shared part meets the backdrop rule in full yet; the theme work
decides how backdrops look (#1268).

## Consequences

- **Easier:** one starting page for any image; a later use of a photo starts from a good file; the
  privacy check happens once, at the only point where it works.
- **Harder:** each photo takes a few minutes to prepare, and stored files are larger. Watch the
  server's disk, and the repository too: a photo an agent may place is kept in
  `src/modules/agents/pictures/`.
- **Not enforced by a machine yet.** Location data and near-copies could be caught by a check when a
  file is uploaded. Until one exists, both rest on the person or agent preparing the photo.

## Links

- Rules: [images on the site](../../guidelines/images.md),
  [license, quality and credit](../../../intelligence/images.md)
- The homepage's photo: [decision 0034](0034-homepage-opens-on-one-photo.md)
