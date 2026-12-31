'use client'

import { BrandLogo, type Brand } from './BrandLogo'
import { Button } from './Button'
import { defineExample } from './example'

// Client: the image component behind a mark cannot be handed from a server page to the button
// A `Record` over the brands: one added to `BrandLogo` fails the type-check until it is listed
const WAYS_IN: Record<Brand, string> = {
  google: 'Continue with Google',
  passkey: 'Sign in with a passkey',
}

export const Default = defineExample({
  purpose: 'The marks of the ways to sign in, kept exactly as supplied, each the same height',
  render: () => (
    <div className="flex items-center justify-center gap-4">
      {(Object.keys(WAYS_IN) as Brand[]).map((brand) => (
        <BrandLogo key={brand} brand={brand} />
      ))}
    </div>
  ),
})

export const OnTheirButtons = defineExample({
  purpose: 'On its large, full-width sign-in button, where the ways in line up',
  render: () => (
    <div className="flex flex-col gap-3">
      {(Object.keys(WAYS_IN) as Brand[]).map((brand) => (
        <Button
          key={brand}
          variant="secondary"
          size="lg"
          fullWidth
          iconStart={<BrandLogo brand={brand} />}
        >
          {WAYS_IN[brand]}
        </Button>
      ))}
    </div>
  ),
})
