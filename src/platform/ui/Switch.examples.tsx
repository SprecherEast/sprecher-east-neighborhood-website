import { defineExample, EXAMPLE_ROW } from './example'
import { Switch, SwitchControl } from './Switch.client'

export const Default = defineExample({
  purpose: 'A setting that takes effect at once; pressing the label turns it too',
  settings: { label: { kind: 'text', default: 'Dark mode' } },
  render: ({ label }) => <Switch label={label} defaultChecked />,
})

export const Off = defineExample({
  purpose: 'Off, with the thumb resting at the start of the track',
  render: () => <Switch label="Dark mode" />,
})

export const Disabled = defineExample({
  purpose: 'Greyed out, on or off: it takes no press',
  render: () => (
    <div className={EXAMPLE_ROW}>
      <Switch label="Reminders off" disabled />
      <Switch label="Reminders on" disabled defaultChecked />
    </div>
  ),
})

export const HiddenLabel = defineExample({
  purpose: 'The words are for screen readers only, where the page already names the switch',
  render: () => <Switch label="Show past events" hideLabel />,
})

export const OwnColor = defineExample({
  purpose: 'A track in its own color, for a switch that stands for a line on a chart',
  render: () => <Switch label="City share" colour="var(--primary-strong)" defaultChecked />,
})

export const TrackAlone = defineExample({
  purpose: 'The track and thumb with no words; give it a name for screen readers',
  of: 'SwitchControl',
  render: () => <SwitchControl aria-label="Show past events" defaultChecked />,
})
