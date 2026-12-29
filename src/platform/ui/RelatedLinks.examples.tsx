import { defineExample } from './example'
import { RelatedLinks } from './RelatedLinks'
import { Text } from './Text'

/** A titled list and, under it, the words each link goes to */
function Related({ title, items }: { title: string; items: { id: string; label: string }[] }) {
  return (
    <div className="flex w-full flex-col gap-3">
      <RelatedLinks
        title={title}
        items={items.map(({ id, label }) => ({ href: `#${id}`, label }))}
      />
      {items.map(({ id, label }) => (
        <Text key={id} variant="small" id={id}>
          Words about “{label}”.
        </Text>
      ))}
    </div>
  )
}

export const Default = defineExample({
  purpose: "A titled list of links for the related content beside or under a page's text",
  render: () => (
    <Related
      title="More about the walk"
      items={[
        { id: 'related-meet', label: 'Where we meet' },
        { id: 'related-bring', label: 'What to bring' },
        { id: 'related-home', label: 'Getting home' },
      ]}
    />
  ),
})

export const LongLinks = defineExample({
  purpose: 'A long link wraps onto a second line and keeps its full tap height',
  render: () => (
    <div className="max-w-52">
      <Related
        title="Before you come"
        items={[
          { id: 'long-weather', label: 'What we do when rain or ice is in the forecast' },
          { id: 'long-kids', label: 'Bringing children, strollers and dogs along' },
        ]}
      />
    </div>
  ),
})
