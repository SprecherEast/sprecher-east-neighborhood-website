'use client'

import { useState } from 'react'
import { z } from 'zod'

import { Button } from '@/platform/ui/Button'
import { Field } from '@/platform/ui/Field.client'
import { Form, type FormStatus } from '@/platform/ui/Form.client'

import { Playground } from './Playground.client'

const MESSAGE = z.object({
  name: z.string().trim().min(1, 'Please enter your name'),
  email: z.email('Please enter your email address'),
})

/** The real form, checks included; it sends nothing anywhere */
function MessageForm({ status }: { status: FormStatus }) {
  const [sent, setSent] = useState(false)
  return (
    <Form
      schema={MESSAGE}
      defaultValues={{ name: '', email: '' }}
      status={sent ? 'success' : status}
      successMessage="Thanks! This is a sample, so nothing was sent."
      onSubmit={() => setSent(true)}
      className="w-full gap-3"
      aria-label="Sample form"
    >
      {({ register, formState: { errors } }) => (
        <>
          <Field label="Full Name" required error={errors.name?.message}>
            <Field.Input autoComplete="off" {...register('name')} />
          </Field>
          <Field label="Email" required error={errors.email?.message}>
            <Field.Input type="email" autoComplete="off" {...register('email')} />
          </Field>
          <div>
            <Button type="submit" size="sm" loading={status === 'submitting'}>
              Send Message
            </Button>
          </div>
        </>
      )}
    </Form>
  )
}

export function LiveForm() {
  return (
    <Playground
      name="Form"
      settings={{
        status: {
          kind: 'choice',
          label: 'State',
          start: 'idle',
          options: { idle: 'Ready', submitting: 'Sending', error: 'Problem', success: 'Sent' },
        },
      }}
    >
      {({ status }) => <MessageForm key={status} status={status} />}
    </Playground>
  )
}

const FIELD_LABELS = {
  text: 'Full Name',
  long: 'Message',
  list: 'Subject',
  money: 'Home value',
  checkbox: 'Email me about new events',
  switch: 'Email me about new events',
} as const

type FieldKind = keyof typeof FIELD_LABELS

const SUBJECTS = [
  { value: 'events', label: 'Events' },
  { value: 'issue', label: 'Neighborhood Issue' },
  { value: 'volunteer', label: 'Volunteering' },
]

function SampleField({
  kind,
  required,
  hint,
  error,
}: {
  kind: FieldKind
  required: boolean
  hint: boolean
  error: boolean
}) {
  const [amount, setAmount] = useState('$350,000')
  const control = {
    text: <Field.Input autoComplete="off" />,
    long: <Field.TextArea />,
    list: <Field.Select placeholder="Choose one" options={SUBJECTS} />,
    money: <Field.Money value={amount} onValueChange={setAmount} />,
    checkbox: <Field.Checkbox />,
    switch: <Field.Switch />,
  }[kind]
  return (
    <Field
      label={FIELD_LABELS[kind]}
      className="w-full"
      required={required}
      hint={hint && 'We only use this to reply to you.'}
      error={error ? 'Please fill this in' : undefined}
    >
      {control}
    </Field>
  )
}

export function LiveField() {
  return (
    <Playground
      name="Form field"
      settings={{
        kind: {
          kind: 'choice',
          label: 'Kind',
          start: 'text',
          options: {
            text: 'Text box',
            long: 'Long text',
            list: 'List',
            money: 'Money',
            checkbox: 'Checkbox',
            switch: 'Switch',
          },
        },
        required: { kind: 'switch', label: 'Required', start: true },
        hint: { kind: 'switch', label: 'Hint', start: false },
        error: { kind: 'switch', label: 'Mistake', start: false },
      }}
    >
      {(values) => <SampleField key={values.kind} {...values} />}
    </Playground>
  )
}
