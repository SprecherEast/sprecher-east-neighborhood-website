import { describeContactContract } from './contactContract'
import { inMemoryContact } from './inMemoryContact'

describeContactContract('the in-memory fake', async () => ({
  async seed(forms) {
    const formIds = Object.fromEntries(forms.map(({ key }, index) => [key, String(index + 1)]))
    const flows = inMemoryContact(
      Object.fromEntries(forms.map(({ key, ...settings }) => [formIds[key] ?? '', settings])),
    )
    return { flows, formIds }
  },
}))
