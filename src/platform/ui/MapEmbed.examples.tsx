import { defineExample } from './example'
import { MapEmbed } from './MapEmbed.client'
import { Text } from './Text'

// Google's "Embed a map" address for the crossing of Sprecher Road and Cottage Grove Road: it needs
// no key, and nothing is asked of Google until a reader opens the map
const CROSSING =
  'https://www.google.com/maps/embed?pb=!1m14!1m12!1m3!1d11660!2d-89.2586!3d43.0839!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!5e0!3m2!1sen!2sus'

/**
 * A drawn stand-in for the map picture: two roads that cross, and a creek to the east. It is made of
 * boxes, because a button sizes any `svg` inside it as an icon, and the picture sits in one.
 */
function MapDrawing() {
  return (
    <span
      role="img"
      aria-label="Drawing of two roads that cross, with a creek to the east"
      className="relative block aspect-video w-full overflow-hidden bg-surface"
    >
      <span className="absolute inset-x-[-5%] top-1/2 h-3 -rotate-6 bg-border" />
      <span className="absolute inset-y-0 left-1/3 w-3 bg-border" />
      <span className="absolute inset-y-[-10%] right-1/5 w-1 rotate-12 bg-primary" />
      <span className="absolute top-1/2 left-1/3 size-5 -translate-x-1 -translate-y-1 rounded-full bg-primary" />
    </span>
  )
}

export const Default = defineExample({
  purpose: 'A map picture; press it or a button to open the live Google map',
  render: () => (
    <MapEmbed
      embedUrl={CROSSING}
      title="Map of Sprecher Road and Cottage Grove Road"
      actionLabel="View the live map"
      preview={<MapDrawing />}
    >
      <Text variant="small">Where Sprecher Road meets Cottage Grove Road.</Text>
    </MapEmbed>
  ),
})

export const WithoutALiveMap = defineExample({
  purpose: 'With no map address, the picture and the words show, with no button',
  render: () => (
    <MapEmbed
      title="Map of Sprecher Road and Cottage Grove Road"
      actionLabel="View the live map"
      preview={<MapDrawing />}
    >
      <Text variant="small">A drawing of the crossing.</Text>
    </MapEmbed>
  ),
})
