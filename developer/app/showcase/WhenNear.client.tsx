'use client'

import React, { useEffect, useRef, useState } from 'react'

/** How far below the screen a preview starts to draw, so it is there when the reader reaches it. */
const AHEAD = '400px'

type BoundaryProps = { fallback: React.ReactNode; children: React.ReactNode }

/** Shows `fallback` in place of children that throw, so the rest of the page goes on. */
export class Boundary extends React.Component<BoundaryProps, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

/**
 * Draws its children once they come near the screen, so a long page starts with none of them to run, and keeps one that
 * throws to itself. Until then a quiet block holds the place.
 */
export function WhenNear({ fallback, children }: BoundaryProps) {
  const place = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState(false)

  useEffect(() => {
    if (!place.current) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return
        observer.disconnect()
        setNear(true)
      },
      { rootMargin: AHEAD },
    )
    observer.observe(place.current)
    return () => observer.disconnect()
  }, [])

  return near ? <Boundary fallback={fallback}>{children}</Boundary> : <Waiting ref={place} />
}

/** The block that holds a preview's place. */
export function Waiting({ ref }: { ref?: React.Ref<HTMLDivElement> }) {
  return (
    <div ref={ref} className="mx-auto h-9 w-32 rounded-lg bg-muted motion-safe:animate-pulse" />
  )
}
