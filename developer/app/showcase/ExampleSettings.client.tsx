'use client'

import { Field } from '@/platform/ui'
import type { ExampleSettings as Settings } from '@/platform/ui/example'

import type { ExampleValues } from './ClientExample.client'

/** The controls of an example's settings: a switch, a list of options or a text box, by the kind of each. */
export function ExampleSettings({
  settings,
  values,
  onChange,
}: {
  settings: Settings
  values: ExampleValues
  onChange: (name: string, value: string | boolean) => void
}) {
  return (
    <div className="grid items-start gap-4 @md:grid-cols-2">
      {Object.entries(settings).map(([name, setting]) => (
        <Field key={name} label={name} hint={setting.description?.replaceAll('`', '')}>
          {setting.kind === 'boolean' ? (
            <Field.Switch
              checked={values[name] === true}
              onCheckedChange={(checked) => onChange(name, checked)}
            />
          ) : setting.kind === 'choice' ? (
            <Field.Select
              options={setting.options.map((option) => ({ label: option, value: option }))}
              value={String(values[name])}
              onValueChange={(value) => onChange(name, value)}
            />
          ) : (
            <Field.Input
              value={String(values[name])}
              onChange={(event) => onChange(name, event.target.value)}
              autoComplete="off"
            />
          )}
        </Field>
      ))}
    </div>
  )
}
