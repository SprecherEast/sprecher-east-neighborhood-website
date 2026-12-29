import { Badge } from './Badge'
import { Disclosure } from './Disclosure'
import { defineExample } from './example'
import { ShareBill, SliceName, type ShareSlice } from './ShareBill'
import { Text } from './Text'

type Tone = ShareSlice['tone']

// A made-up $200 picnic bill: the percents add up to 100 and the amounts to the total
const SLICES: ShareSlice[] = [
  { key: 'food', name: 'Food', amount: '$80', percent: 40, share: 40, tone: 'rust' },
  { key: 'games', name: 'Games', amount: '$60', percent: 30, share: 30, tone: 'amber' },
  {
    key: 'supplies',
    name: 'Supplies and signs',
    shortName: 'Supplies',
    amount: '$40',
    percent: 20,
    share: 20,
    tone: 'mint',
  },
  { key: 'thanks', name: 'Thank-you cards', amount: '$20', percent: 10, share: 10, tone: 'green' },
]

export const Default = defineExample({
  purpose: 'One whole as a receipt: a row for each part with its share, dollars and bar',
  render: () => (
    <ShareBill
      title="Sample picnic bill"
      titleAside={<Badge size="xs">Sample</Badge>}
      label="Parts of the sample picnic bill"
      slices={SLICES}
      total={{ label: 'Total', amount: '$200' }}
      className="max-w-sm"
    />
  ),
})

export const WithARowUnderASlice = defineExample({
  purpose: 'Extra detail sits under its own part, set in and marked in its color',
  render: () => (
    <ShareBill
      label="Parts of the sample picnic bill, with more on games"
      slices={SLICES}
      total={{ label: 'Total', amount: '$200' }}
      nested={{
        after: 'games',
        children: (
          <Disclosure variant="listRow" summary="More on games">
            <Text variant="small">Made-up detail: a ball, chalk and a kite.</Text>
          </Disclosure>
        ),
      }}
      className="max-w-sm"
    />
  ),
})

export const EveryTone = defineExample({
  purpose: 'The four tones a part can take; each row also says its name and share',
  render: () => {
    // A `Record` over the tones: one added fails the type-check until listed
    const names: Record<Tone, string> = {
      rust: 'Rust',
      amber: 'Amber',
      mint: 'Mint',
      green: 'Green',
    }
    return (
      <ShareBill
        label="The four tones, in equal parts"
        slices={(Object.keys(names) as Tone[]).map((tone) => ({
          key: tone,
          name: names[tone],
          amount: '$25',
          percent: 25,
          share: 25,
          tone,
        }))}
        total={{ label: 'Total', amount: '$100' }}
        className="max-w-sm"
      />
    )
  },
})

export const ShortOnPhones = defineExample({
  purpose: 'On screens under 24rem only the short start shows; screen readers hear the whole name',
  of: 'SliceName',
  render: () => (
    <Text variant="small">
      <SliceName name="Supplies and signs" shortName="Supplies" />
    </Text>
  ),
})

export const WholeName = defineExample({
  purpose: 'With no short form, or one that does not start the name, the whole name always shows',
  of: 'SliceName',
  render: () => (
    <div className="flex flex-col gap-1">
      <Text variant="small">
        <SliceName name="Thank-you cards" />
      </Text>
      <Text variant="small">
        <SliceName name="Supplies and signs" shortName="Signs" />
      </Text>
    </div>
  ),
})
