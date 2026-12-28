import { defineExample } from './example'
import { ImageCredit } from './ImageCredit'

type CreditedImage = NonNullable<Parameters<typeof ImageCredit>[0]['image']>
type License = NonNullable<CreditedImage['license']>

/** An image with a credit and no file: the line under a photo needs only these words. */
const photo = (id: number, extra: Partial<CreditedImage>): CreditedImage => ({
  id,
  url: null,
  alt: '',
  credit: 'Example Photographer',
  ...extra,
})

// A `Record` over the licenses: a new one fails the type-check until it has an image here
const BY_LICENSE: Record<License, CreditedImage> = {
  own: photo(1, { license: 'own', credit: 'Sprecher East volunteers' }),
  permission: photo(2, { license: 'permission', credit: 'Example Photographer, with permission' }),
  'cc-by': photo(3, {
    license: 'cc-by',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  }),
  'cc-by-sa': photo(4, {
    license: 'cc-by-sa',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
  }),
  cc0: photo(5, {
    license: 'cc0',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
  }),
  other: photo(6, { license: 'other', credit: 'Example Photographer, free to share with credit' }),
}

export const Default = defineExample({
  purpose: 'Who took a photo, under it',
  render: () => <ImageCredit image={BY_LICENSE.own} />,
})

export const Licenses = defineExample({
  purpose: 'Each license; a Creative Commons one is named and linked to its terms',
  render: () => (
    <div className="flex flex-col gap-2">
      {Object.values(BY_LICENSE).map((image) => (
        <ImageCredit key={image.id} image={image} />
      ))}
    </div>
  ),
})

export const LinkedSource = defineExample({
  purpose: 'With a source address, the name links to where the photo came from',
  render: () => (
    <ImageCredit
      image={{
        ...BY_LICENSE['cc-by-sa'],
        credit: 'Example photo page',
        sourceUrl: 'https://example.com',
      }}
    />
  ),
})
