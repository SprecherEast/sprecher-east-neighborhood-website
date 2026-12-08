'use client'
import { Controller } from 'react-hook-form'

import { Field, type FormApi, type SelectOption } from '@/platform/ui'

import { type ContactField, type ContactValueField, isValueField } from '../domain/form'
import { Message } from './Message'
import { countryOptions } from './countryOptions'
import { stateOptions } from './stateOptions'

export type FormValues = Record<string, unknown>

type Props = {
  field: ContactField
  form: FormApi<FormValues, FormValues>
}

const choices = (
  field: ContactValueField,
): { options: readonly SelectOption[]; placeholder: string } => {
  if (field.kind === 'select') {
    return { options: field.options, placeholder: field.placeholder || 'Choose one' }
  }
  if (field.kind === 'state') return { options: stateOptions, placeholder: 'Choose a state' }
  return { options: countryOptions, placeholder: 'Choose a country' }
}

/** One field of a form built in the CMS, drawn with the shared `Field`. */
export function FormBuilderField({ field, form }: Props) {
  if (!isValueField(field)) return <Message message={field.message} />

  const { name } = field
  const frame = { label: field.label, required: field.required, width: field.width }

  switch (field.kind) {
    case 'text':
    case 'email':
    case 'number':
      return (
        <Field {...frame} error={form.formState.errors[name]?.message}>
          <Field.Input
            type={field.kind}
            autoComplete={field.kind === 'email' ? 'email' : undefined}
            {...form.register(name)}
          />
        </Field>
      )
    case 'textarea':
      return (
        <Field {...frame} error={form.formState.errors[name]?.message}>
          <Field.TextArea autoGrow {...form.register(name)} />
        </Field>
      )
    case 'checkbox':
      // Radix controls have no native input to register, so they go through a Controller
      return (
        <Controller
          control={form.control}
          name={name}
          render={({ field: control, fieldState }) => (
            <Field {...frame} error={fieldState.error?.message}>
              <Field.Checkbox
                name={control.name}
                checked={control.value === true}
                onCheckedChange={control.onChange}
                onBlur={control.onBlur}
                ref={control.ref}
              />
            </Field>
          )}
        />
      )
    default:
      return (
        <Controller
          control={form.control}
          name={name}
          render={({ field: control, fieldState }) => (
            <Field {...frame} error={fieldState.error?.message}>
              <Field.Select
                {...choices(field)}
                name={control.name}
                value={typeof control.value === 'string' ? control.value : ''}
                onValueChange={control.onChange}
                onBlur={control.onBlur}
                ref={control.ref}
              />
            </Field>
          )}
        />
      )
  }
}
