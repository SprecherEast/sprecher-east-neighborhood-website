import { defineExample } from './example'
import { MapEmbed } from './MapEmbed.client'
import { Text } from './Text'

// Google's "Embed a map" address for the crossing of Sprecher Road and Cottage Grove Road: it needs
// no key, and nothing is asked of Google until a reader opens the map
const CROSSING =
  'https://www.google.com/maps/embed?pb=!1m14!1m12!1m3!1d11660!2d-89.2586!3d43.0839!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!5e0!3m2!1sen!2sus'

/** A drawn stand-in for the map picture: two roads that cross, and a creek. */
function MapDrawing() {
  return (
    <svg
      viewBox="0 0 160 100"
      role="img"
      aria-label="Drawing of two roads that cross, with a creek to the east"
      className="w-full bg-surface"
    >
      <path d="M0 52 L96 46 L160 24" className="fill-none stroke-border" strokeWidth="7" />
      <path d="M58 0 V58 L38 100" className="fill-none stroke-border" strokeWidth="7" />
      <path
        d="M112 0 Q104 30 118 44 T112 80 T160 66"
        className="fill-none stroke-primary"
        strokeWidth="2"
      />
      <circle cx="58" cy="49" r="6" className="fill-primary" />
    </svg>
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
