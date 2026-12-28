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
  purpose: "A sign-in button with the provider's own mark, kept exactly as supplied",
  render: () => (
    <Button variant="secondary" size="lg" fullWidth iconStart={<BrandLogo brand="google" />}>
      {WAYS_IN.google}
    </Button>
  ),
})

export const Brands = defineExample({
  purpose: 'Every mark, each the same height, so the ways to sign in line up',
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
