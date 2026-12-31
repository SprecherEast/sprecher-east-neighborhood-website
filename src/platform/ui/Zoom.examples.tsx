import { defineExample } from './example'
import { Zoom } from './Zoom.client'

/** A small drawing of a park, so there is something to enlarge. */
function ParkDrawing() {
  return (
    <svg
      viewBox="0 0 200 80"
      role="img"
      aria-label="Drawing of two trees and a path"
      className="w-full"
    >
      <rect width="200" height="80" rx="8" className="fill-surface" />
      <path d="M0 68 Q60 52 110 64 T200 58" className="fill-none stroke-border" strokeWidth="6" />
      <rect x="47" y="38" width="6" height="22" className="fill-muted-foreground" />
      <circle cx="50" cy="30" r="17" className="fill-primary" />
      <rect x="137" y="34" width="6" height="22" className="fill-muted-foreground" />
      <circle cx="140" cy="26" r="14" className="fill-primary" />
    </svg>
  )
}

export const Default = defineExample({
  purpose: 'A picture with an icon on its corner: press either one to enlarge it',
  render: () => (
    <Zoom title="A park path" className="mx-auto w-full max-w-60" trigger="icon">
      <ParkDrawing />
    </Zoom>
  ),
})

export const WithButton = defineExample({
  purpose: 'A button that says "Enlarge" instead of the icon, as charts have',
  render: () => (
    <Zoom title="A park path" className="mx-auto w-full max-w-60">
      <ParkDrawing />
    </Zoom>
  ),
})
