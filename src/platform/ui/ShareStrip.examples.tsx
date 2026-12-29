import { defineExample } from './example'
import { ShareStrip, type ShareStripPart } from './ShareStrip'
import { Text } from './Text'

type Tone = ShareStripPart['tone']

export const Default = defineExample({
  purpose: 'One whole as a slim row of segments, with the parts written beside it in order',
  render: () => (
    <div className="flex max-w-sm flex-col gap-2">
      <Text variant="small">Sample picnic fund, left to right: Food 60%, Games 40%</Text>
      <ShareStrip
        label="Sample picnic fund"
        parts={[
          { name: 'Food', percent: 60, tone: 'rust' },
          { name: 'Games', percent: 40, tone: 'mint' },
        ]}
      />
    </div>
  ),
})

export const EveryTone = defineExample({
  purpose: 'The four tones a segment can take, named left to right',
  render: () => {
    // A `Record` over the tones: one added fails the type-check until listed
    const names: Record<Tone, string> = {
      rust: 'Rust',
      amber: 'Amber',
      mint: 'Mint',
      green: 'Green',
    }
    return (
      <div className="flex max-w-sm flex-col gap-2">
        <Text variant="small">Left to right: Rust 25%, Amber 25%, Mint 25%, Green 25%</Text>
        <ShareStrip
          label="Four equal parts"
          parts={(Object.keys(names) as Tone[]).map((tone) => ({
            name: names[tone],
            percent: 25,
            tone,
          }))}
        />
      </div>
    )
  },
})

export const NothingToShare = defineExample({
  purpose: 'When every part is zero, no strip is drawn',
  render: () => (
    <div className="flex max-w-sm flex-col gap-2">
      <Text variant="small">Sample: nothing spent yet, so there is no strip below</Text>
      <ShareStrip label="Sample fund" parts={[{ name: 'Food', percent: 0, tone: 'rust' }]} />
    </div>
  ),
})
