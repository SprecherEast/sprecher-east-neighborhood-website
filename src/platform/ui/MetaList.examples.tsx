import { CalendarDays, Clock, MapPin } from 'lucide-react'

import { defineExample } from './example'
import { MetaList } from './MetaList'

export const Default = defineExample({
  purpose: 'Facts with a name: each label sits above its value',
  render: () => (
    <MetaList
      items={[
        { label: 'Day', value: 'Saturday' },
        { label: 'Time', value: '9 to 11 am' },
        { label: 'Meet at', value: 'The park shelter' },
      ]}
    />
  ),
})

export const WithIcons = defineExample({
  purpose: 'Facts that an icon explains, one per line, without labels',
  render: () => (
    <MetaList
      items={[
        { icon: <CalendarDays aria-hidden="true" />, value: 'Saturday' },
        { icon: <Clock aria-hidden="true" />, value: '9 to 11 am' },
        { icon: <MapPin aria-hidden="true" />, value: 'The park shelter' },
      ]}
    />
  ),
})
