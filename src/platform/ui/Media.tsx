import React, { Fragment } from 'react'

import type { MediaProps } from './mediaProps'

import { ImageMedia } from './ImageMedia.client'
import { VideoMedia } from './VideoMedia.client'

/** A picture or a video from the library, whichever the item is. */
export const Media: React.FC<MediaProps> = (props) => {
  const { className, htmlElement = 'div', resource } = props

  const isVideo = typeof resource === 'object' && resource?.mimeType?.includes('video')
  const Tag = htmlElement || Fragment

  return (
    <Tag
      {...(htmlElement !== null
        ? {
            className,
          }
        : {})}
    >
      {isVideo ? <VideoMedia {...props} /> : <ImageMedia {...props} />}
    </Tag>
  )
}
