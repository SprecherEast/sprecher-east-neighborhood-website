'use client'
import { useRouter } from 'next/navigation'
import React, { useMemo, useState } from 'react'
import { cn } from '@/platform/lib/cn'
import { RichText } from '@/platform/richtext/RichText'
import { Button, Form, type FormStatus } from '@/platform/ui'
import { Card } from '@/platform/ui/Card'

import { asksForEmailAddress, type ContactFormBlock, toContactSubmission } from '../domain/form'
import { postFormSubmission } from './api'
import { CONFIRM_EMAIL_NOTE } from './confirmEmailNote'
import { FormBuilderField, type FormValues } from './FormBuilderField.client'
import { toDefaultValues, toFormSchema } from './formSchema'
import { toSubmitErrorMessage } from './submitErrorMessage'
import { TurnstileWidget } from '@/platform/turnstile/TurnstileWidget.client'
import { useRobotCheck } from '@/platform/turnstile/useRobotCheck.client'
import { READING_WIDTH_LG } from '@/platform/ui/layoutSizes'

/** A form built in the CMS, drawn from the domain's `ContactFormBlock` (decision 0026 item 16). */
export const FormBlock: React.FC<ContactFormBlock> = ({ form, intro }) => {
  const { id: formID, confirmation, fields, submitLabel } = form

  const schema = useMemo(() => toFormSchema(fields), [fields])
  const defaultValues = useMemo(() => toDefaultValues(fields), [fields])
  const [status, setStatus] = useState<FormStatus>('idle')
  const [errorMessage, setErrorMessage] = useState('')
  const router = useRouter()
  // Spam check (Cloudflare Turnstile): only when a site key is configured
  const robotCheck = useRobotCheck()

  const fail = (message: string) => {
    setErrorMessage(message)
    setStatus('error')
  }

  // `Form` ignores a second submit while this runs, so one single-use token is sent once
  const onSubmit = async (values: FormValues) => {
    const pending = robotCheck.pendingMessage()
    if (pending) {
      fail(pending)
      return
    }
    setStatus('submitting')
    let succeeded = false
    try {
      const response = await postFormSubmission(
        toContactSubmission(formID, values),
        robotCheck.token,
      )
      // The server's own message stays out of the page (#204); the server logs it
      if (!response.ok) {
        fail(toSubmitErrorMessage(response.status))
        return
      }
      succeeded = true
      setStatus('success')
      if (confirmation.kind === 'redirect') router.push(confirmation.url)
    } catch {
      fail(toSubmitErrorMessage(null))
    } finally {
      if (!succeeded) robotCheck.renewToken()
    }
  }

  const sent = status === 'success'
  // A message waits for its sender's click (#274), so a form that asks for an email says so
  const asksForEmail = asksForEmailAddress(form)
  const thanks =
    confirmation.kind === 'message' ? (
      <RichText data={confirmation.message} enableGutter={false} enableProse={false} />
    ) : null

  return (
    <div className={cn('container py-10 md:py-14', READING_WIDTH_LG)}>
      {intro && !sent && <RichText className="mb-8 lg:mb-12" data={intro} enableGutter={false} />}
      <Card variant="outline" padding="sm" className="lg:p-6">
        <Form
          id={String(formID)}
          aria-label={form.title || 'Form'}
          schema={schema}
          defaultValues={defaultValues}
          onSubmit={onSubmit}
          status={status}
          successMessage={
            thanks || asksForEmail ? (
              <>
                {thanks}
                {asksForEmail && (
                  <p className={thanks ? 'mt-2' : undefined}>{CONFIRM_EMAIL_NOTE}</p>
                )}
              </>
            ) : undefined
          }
          errorMessage={errorMessage}
        >
          {/* Once sent, only the confirmation is left */}
          {(form) =>
            !sent && (
              <>
                {fields.map((field, index) => (
                  <FormBuilderField key={index} field={field} form={form} />
                ))}
                <div className="flex flex-col gap-6">
                  {robotCheck.enabled && <TurnstileWidget {...robotCheck.widgetProps} />}
                  <div>
                    <Button
                      fullWidth="mobile"
                      loading={status === 'submitting'}
                      size="lg"
                      type="submit"
                    >
                      {status === 'submitting' ? 'Sending' : submitLabel || 'Send'}
                    </Button>
                  </div>
                </div>
              </>
            )
          }
        </Form>
      </Card>
    </div>
  )
}
