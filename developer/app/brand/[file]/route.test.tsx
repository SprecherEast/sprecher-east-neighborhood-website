// @vitest-environment jsdom
// The developer site has no public folder: the site's brand files are written into the export by this route.
import fs from 'node:fs'
import path from 'node:path'

import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { BrandLogo, type Brand } from '@/platform/ui/BrandLogo'

import { dynamicParams, generateStaticParams, GET } from './route'

afterEach(cleanup)
const SOURCE = path.resolve(__dirname, '../../../../public/brand')
const get = (file: string) => GET(new Request('http://x/'), { params: Promise.resolve({ file }) })
// A `Record`, so a brand added to `BrandLogo` fails the type-check until it is listed
const BRANDS: Record<Brand, true> = { google: true, passkey: true }

describe('the brand files of the developer site', () => {
  it('are every file of the site’s own folder, and nothing else can be asked for', () => {
    expect(generateStaticParams()).toEqual(fs.readdirSync(SOURCE).map((file) => ({ file })))
    expect(dynamicParams).toBe(false)
  })

  it.each(generateStaticParams())(
    'serve $file as it is, from its single source',
    async ({ file }) => {
      const answer = await get(file)
      expect(answer.headers.get('content-type')).toBe('image/png')
      expect(Buffer.from(await answer.arrayBuffer())).toEqual(
        fs.readFileSync(path.join(SOURCE, file)),
      )
    },
  )

  it('hold every logo the kit draws', () => {
    const { container } = render(
      <>
        {(Object.keys(BRANDS) as Brand[]).map((brand) => (
          <BrandLogo key={brand} brand={brand} />
        ))}
      </>,
    )
    const drawn = [...container.querySelectorAll('img')].map((image) => image.getAttribute('src'))
    expect(drawn).toHaveLength(Object.keys(BRANDS).length)
    const served = generateStaticParams().map(({ file }) => `/brand/${file}`)
    for (const address of drawn) expect(served).toContain(address)
  })
})
