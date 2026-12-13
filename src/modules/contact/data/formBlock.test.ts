import { describe, expect, it } from 'vitest'

import type { Form, FormBlock } from '@/payload-types'

import { toContactFormBlock } from './formBlock'

const richText = (text: string) =>
  ({
    root: {
      type: 'root',
      children: [{ type: 'paragraph', version: 1, children: [{ type: 'text', text, version: 1 }] }],
      direction: null,
      format: '',
      indent: 0,
      version: 1,
    },
  }) as NonNullable<Form['confirmationMessage']>

const storedForm = (overrides: Partial<Form> = {}): Form => ({
  id: 7,
  title: 'Contact',
  fields: [],
  submitButtonLabel: 'Send Message',
  confirmationType: 'message',
  confirmationMessage: richText('Thanks'),
  emails: [{ emailTo: 'team@example.com', subject: 'New message' }],
  updatedAt: '2026-12-01T00:00:00.000Z',
  createdAt: '2026-12-01T00:00:00.000Z',
  ...overrides,
})

const block = (form: FormBlock['form'], overrides: Partial<FormBlock> = {}): FormBlock => ({
  blockType: 'formBlock',
  form,
  enableIntro: false,
  ...overrides,
})

describe('toContactFormBlock', () => {
  it('keeps what the site reads and never the email settings', () => {
    const result = toContactFormBlock(block(storedForm()))
    expect(result?.form).toEqual({
      id: 7,
      title: 'Contact',
      fields: [],
      submitLabel: 'Send Message',
      confirmation: { kind: 'message', message: richText('Thanks') },
    })
    expect(JSON.stringify(result)).not.toContain('team@example.com')
  })

  it('translates every field kind, in order', () => {
    const fields: NonNullable<Form['fields']> = [
      { blockType: 'text', name: 'name', label: 'Name', required: true, width: 50 },
      { blockType: 'email', name: 'email', label: null, width: 100 },
      { blockType: 'textarea', name: 'message', label: 'Message', defaultValue: 'Hi' },
      { blockType: 'number', name: 'age', label: 'Age', defaultValue: 30 },
      { blockType: 'checkbox', name: 'agree', label: 'I agree', required: true },
      {
        blockType: 'select',
        name: 'topic',
        label: 'Topic',
        placeholder: 'Pick a topic',
        options: [{ id: 'a', label: 'Parks', value: 'parks' }],
        defaultValue: 'parks',
      },
      { blockType: 'state', name: 'state', label: 'State' },
      { blockType: 'country', name: 'country', label: 'Country', width: 50 },
      { blockType: 'message', message: richText('Between the fields') },
    ]
    expect(toContactFormBlock(block(storedForm({ fields })))?.form.fields).toEqual([
      {
        kind: 'text',
        name: 'name',
        label: 'Name',
        required: true,
        width: 'half',
        defaultValue: null,
      },
      // No label: the screen shows the name, as it always did
      {
        kind: 'email',
        name: 'email',
        label: 'email',
        required: false,
        width: 'full',
        defaultValue: null,
      },
      {
        kind: 'textarea',
        name: 'message',
        label: 'Message',
        required: false,
        width: 'full',
        defaultValue: 'Hi',
      },
      { kind: 'number', name: 'age', label: 'Age', required: false, width: 'full', defaultValue: 30 },
      {
        kind: 'checkbox',
        name: 'agree',
        label: 'I agree',
        required: true,
        width: 'full',
        defaultValue: null,
      },
      {
        kind: 'select',
        name: 'topic',
        label: 'Topic',
        required: false,
        width: 'full',
        placeholder: 'Pick a topic',
        options: [{ label: 'Parks', value: 'parks' }],
        defaultValue: 'parks',
      },
      { kind: 'state', name: 'state', label: 'State', required: false, width: 'full' },
      { kind: 'country', name: 'country', label: 'Country', required: false, width: 'half' },
      { kind: 'message', message: richText('Between the fields') },
    ])
  })

  it('leaves out a field kind the site does not draw', () => {
    const fields = [
      { blockType: 'radio', name: 'pick', label: 'Pick one' },
      { blockType: 'text', name: 'name', label: 'Name' },
    ] as unknown as NonNullable<Form['fields']>
    const result = toContactFormBlock(block(storedForm({ fields })))
    expect(result?.form.fields.map((field) => field.kind)).toEqual(['text'])
  })

  it('gives an empty message between the fields as null', () => {
    const fields: NonNullable<Form['fields']> = [{ blockType: 'message', message: null }]
    expect(toContactFormBlock(block(storedForm({ fields })))?.form.fields).toEqual([
      { kind: 'message', message: null },
    ])
  })

  it('reads the confirmation: a message, a redirect, or none', () => {
    const redirect = storedForm({ confirmationType: 'redirect', redirect: { url: '/thanks' } })
    expect(toContactFormBlock(block(redirect))?.form.confirmation).toEqual({
      kind: 'redirect',
      url: '/thanks',
    })
    // A redirect with no address, a message with no text, or no type at all shows no thanks
    const cases: Partial<Form>[] = [
      { confirmationType: 'redirect', redirect: undefined },
      { confirmationType: 'message', confirmationMessage: null },
      { confirmationType: null },
    ]
    for (const overrides of cases) {
      expect(toContactFormBlock(block(storedForm(overrides)))?.form.confirmation).toEqual({
        kind: 'none',
      })
    }
  })

  it('carries the intro only when the block turns it on', () => {
    const intro = richText('Write to us')
    expect(toContactFormBlock(block(storedForm(), { enableIntro: true, introContent: intro }))?.intro)
      .toEqual(intro)
    expect(
      toContactFormBlock(block(storedForm(), { enableIntro: false, introContent: intro }))?.intro,
    ).toBeNull()
    expect(toContactFormBlock(block(storedForm(), { enableIntro: true }))?.intro).toBeNull()
  })

  it('gives no submit label when the form has none', () => {
    expect(
      toContactFormBlock(block(storedForm({ submitButtonLabel: null })))?.form.submitLabel,
    ).toBeNull()
  })

  it('shows nothing when the form is not loaded', () => {
    expect(toContactFormBlock(block(7))).toBeNull()
  })
})
