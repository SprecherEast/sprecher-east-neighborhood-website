'use client'

import { z } from 'zod'

import { Button } from '@/platform/ui/Button'
import { Field } from '@/platform/ui/Field.client'
import { Form } from '@/platform/ui/Form.client'
import { LoadMoreFooter } from '@/platform/ui/LoadMore.client'
import { Toast } from '@/platform/ui/Toast.client'

/*
 * The samples whose component takes a handler, so they are drawn from a client file. Each is a still
 * picture: its box on the page is `inert`, so no handler ever runs.
 */
const still = () => undefined

export function FieldSample() {
  return (
    <Field label="Street" className="w-full" hint="Just the name is fine.">
      <Field.Input autoComplete="off" />
    </Field>
  )
}

export function FormSample() {
  return (
    <Form schema={z.object({})} onSubmit={still} status="idle" className="w-full gap-2">
      {() => (
        <>
          <Field label="Email">
            <Field.Input type="email" autoComplete="off" />
          </Field>
          <div>
            <Button type="submit" size="sm">
              Send
            </Button>
          </div>
        </>
      )}
    </Form>
  )
}

export function ToastSample() {
  return (
    <div className="relative h-20 w-full">
      <Toast
        tone="success"
        message="Your note is in."
        ending="close"
        placement="panel"
        onDismiss={still}
      />
    </div>
  )
}

export function LoadMoreSample() {
  return (
    <LoadMoreFooter
      noun="events"
      shownCount={6}
      firstItemNumber={1}
      total={18}
      hasMore
      status="idle"
      autoLoad={false}
      onLoadMore={still}
      fallbackHref="#more"
      className="mt-0"
    />
  )
}
