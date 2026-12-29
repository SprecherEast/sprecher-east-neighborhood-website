import { defineExample } from '@/platform/ui/example'

import { Chart } from './Chart'
import { ChartZoom } from './ChartZoom.client'

export const Default = defineExample({
  purpose:
    'Press Enlarge, or the drawing, for the same chart full screen, bigger where there is room',
  render: () => (
    <ChartZoom title="Sample: books shared">
      <Chart
        zoom={false}
        numbers="screen-reader"
        spec={{
          kind: 'bar',
          orientation: 'horizontal',
          title: 'Sample: books shared',
          summary: 'Made-up figures.',
          unit: 'count',
          data: [
            { key: 'april', label: 'April', value: 14 },
            { key: 'may', label: 'May', value: 21 },
          ],
        }}
      />
    </ChartZoom>
  ),
})
