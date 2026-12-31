import { Badge } from './Badge'
import { Card, CardBody, CardFooter, CardMedia, CardMeta, CardTitle, type CardProps } from './Card'
import { defineExample } from './example'
import { Text } from './Text'

// `Record`s over the card's choices: one added to `Card` fails the type-check until it has words
const LOOKS: Record<NonNullable<CardProps['variant']>, string> = {
  elevated: 'Content cards',
  outline: 'Form boxes',
  muted: 'A panel inside a page',
  tinted: 'A sidebar box',
  success: 'A good outcome',
  danger: 'A problem to know about',
  neutral: 'A quiet outcome',
  accent: 'A tool to use',
}
const SPACE: Record<NonNullable<CardProps['padding']>, string> = {
  none: 'No space: for a picture that reaches the edges',
  xs: 'Extra small, for compact cards on a phone',
  sm: 'Small',
  md: 'Medium, the usual',
  lg: 'Large, with more room from a tablet up',
}

/** A drawn stand-in for a photo: a tree beside a path. */
function CardDrawing() {
  return (
    <svg
      viewBox="0 0 160 90"
      role="img"
      aria-label="Drawing of a tree beside a path"
      className="h-full w-full bg-surface"
      preserveAspectRatio="xMidYMid slice"
    >
      <path d="M0 74 Q80 60 160 74 V90 H0 Z" className="fill-border" />
      <rect x="76" y="40" width="8" height="30" className="fill-muted-foreground" />
      <circle cx="80" cy="34" r="20" className="fill-primary" />
    </svg>
  )
}

export const Default = defineExample({
  purpose: 'A card with a heading and a line of text',
  of: ['Card', 'CardTitle'],
  render: () => (
    <Card as="article">
      <CardTitle>Fall park cleanup</CardTitle>
      <Text variant="small" className="mt-2">
        Gloves and bags are ready for anyone who joins.
      </Text>
    </Card>
  ),
})

export const Facts = defineExample({
  purpose: 'A row of small facts under the heading, such as when and what kind',
  of: ['CardMeta', 'CardTitle'],
  render: () => (
    <Card as="article">
      <CardTitle>Story time outdoors</CardTitle>
      <CardMeta className="mt-2">
        <span>Saturday, 10 am</span>
        <Badge variant="neutral">Families</Badge>
      </CardMeta>
    </Card>
  ),
})

export const Footer = defineExample({
  purpose: 'Tags or actions sit in a footer at the bottom of the card',
  of: 'CardFooter',
  render: () => (
    <Card as="article">
      <CardTitle>Neighborhood plant swap</CardTitle>
      <CardFooter>
        <Badge variant="neutral">Gardening</Badge>
        <Badge variant="neutral">All ages</Badge>
      </CardFooter>
    </Card>
  ),
})

export const PictureOnTop = defineExample({
  purpose: 'A picture that reaches the card edges, with the words padded under it',
  of: ['CardMedia', 'CardBody', 'Card'],
  render: () => (
    <Card as="article" padding="none" className="mx-auto max-w-sm">
      <CardMedia>
        <CardDrawing />
      </CardMedia>
      <CardBody>
        <CardTitle>A walk among the fall colors</CardTitle>
        <Text variant="small" className="mt-2">
          An easy loop, with benches along the way.
        </Text>
      </CardBody>
    </Card>
  ),
})

export const Looks = defineExample({
  purpose: 'Every look, each for one kind of box; a tone always comes with words',
  render: () => (
    <div className="grid gap-3 sm:grid-cols-2">
      {(Object.keys(LOOKS) as (keyof typeof LOOKS)[]).map((variant) => (
        <Card key={variant} variant={variant} padding="sm">
          {LOOKS[variant]}
        </Card>
      ))}
    </div>
  ),
})

export const Spacing = defineExample({
  purpose: 'The space inside a card, from none to large',
  render: () => (
    <div className="flex flex-col gap-3">
      {(Object.keys(SPACE) as (keyof typeof SPACE)[]).map((padding) => (
        <Card key={padding} padding={padding} variant="outline">
          {padding === 'none' ? (
            <div className="bg-primary/10 py-3 text-center">{SPACE[padding]}</div>
          ) : (
            SPACE[padding]
          )}
        </Card>
      ))}
    </div>
  ),
})

export const WholeCardLink = defineExample({
  purpose: 'The whole card opens the title link, and lifts on hover when it is interactive',
  of: ['Card', 'CardTitle'],
  settings: { interactive: { kind: 'boolean', default: true } },
  render: ({ interactive }) => (
    <div className="flex flex-col gap-3">
      <Card as="article" interactive={interactive}>
        <CardTitle href="#card-bring-list">What to bring to the cleanup</CardTitle>
      </Card>
      <Text variant="small" id="card-bring-list">
        What to bring: sturdy shoes, a water bottle and a hat.
      </Text>
    </div>
  ),
})
