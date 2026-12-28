import fs from 'node:fs'
import path from 'node:path'

/** The site's own brand files: their single source, which the site serves at the same address. */
const SOURCE = path.join(process.cwd(), 'public/brand')

/** Only the files that are there are written; any other name is not found. */
export const dynamicParams = false
export const generateStaticParams = () => fs.readdirSync(SOURCE).map((file) => ({ file }))

/**
 * Writes the site's brand files (the logos `BrandLogo` draws) into the export at `/brand/`, where the kit's components
 * look for them (#1533). This project has no `public` folder: the files are read as the pages are built, so there is no
 * second copy to keep. `ops/developer-site-check.sh` refuses to publish the pages without them.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params
  return new Response(fs.readFileSync(path.join(SOURCE, file)), {
    headers: { 'content-type': 'image/png' },
  })
}
