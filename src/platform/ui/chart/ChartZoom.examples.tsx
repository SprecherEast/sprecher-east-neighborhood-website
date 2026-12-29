import { defineExample } from '@/platform/ui/example'

import { Chart } from './Chart'
import { ChartZoom } from './ChartZoom.client'

export const Default = defineExample({
  purpose: 'Press Enlarge, or the drawing, to see the same chart bigger in a full-screen window',
  render: () => (
    <ChartZoom title="Sample: books shared">
      <Chart
        zoom={false}
        spec={{
          kind: 'bar',
          orientation: 'horizontal',
          title: 'Sample: books shared',
          summary: 'Made-up figures for two months.',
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
