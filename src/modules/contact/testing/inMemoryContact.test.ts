import { describeContactContract } from './contactContract'
import { inMemorySubmissions } from './inMemoryContact'

describeContactContract('the in-memory fake', async () => ({
  async seed(forms, submissions = []) {
    const formIds = Object.fromEntries(forms.map(({ key }, index) => [key, String(index + 1)]))
    const submissionIds = Object.fromEntries(
      submissions.map(({ key }, index) => [key, String(index + 1)]),
    )
    const store = inMemorySubmissions(
      Object.fromEntries(forms.map(({ key, ...settings }) => [formIds[key] ?? '', settings])),
      submissions.map(({ key, form, ...message }) => ({
        ...message,
        id: submissionIds[key] ?? '',
        form: formIds[form] ?? null,
        heldEmails: message.heldEmails && [...message.heldEmails],
      })),
    )
    return { store, formIds, submissionIds }
  },
}))
