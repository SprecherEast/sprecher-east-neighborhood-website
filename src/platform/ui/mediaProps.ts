import type { StaticImageData } from 'next/image'
import type { ElementType, Ref } from 'react'

import type { IMAGE_QUALITIES } from '@/imageQualities'
import type { ImageRef } from '@/platform/lib'

export interface MediaProps {
  alt?: string
  className?: string
  fill?: boolean // for NextImage only
  /** Crop around the upload's focal point (`focalX`, `focalY`) instead of the centre; for a picture shown cropped with `object-cover` */
  atFocalPoint?: boolean // for NextImage only
  htmlElement?: ElementType | null
  pictureClassName?: string
  imgClassName?: string
  onClick?: () => void
  onLoad?: () => void
  loading?: 'lazy' | 'eager' // for NextImage only
  /**
   * The first screen's largest picture, one per page (the title photo, a hero's photo, or else the
   * page's backdrop): loads at once at high fetch priority, never lazily. Every other picture is
   * lazy. For NextImage only (#2036)
   */
  firstScreen?: boolean
  quality?: (typeof IMAGE_QUALITIES)[keyof typeof IMAGE_QUALITIES] // for NextImage only; `full` when left out
  ref?: Ref<HTMLImageElement | HTMLVideoElement | null>
  resource?: ImageRef | null // an upload, as the Payload adapter kit maps it (`toImageRef`)
  size?: string // for NextImage only
  src?: StaticImageData // for static media
  videoClassName?: string
}
