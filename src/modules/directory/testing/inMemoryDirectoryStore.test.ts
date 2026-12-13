import type { RichTextValue } from '@/platform/lib'

import {
  describeDirectoryStoreContract,
  type DirectoryStoreHarness,
} from './directoryStoreContract'
import { inMemoryDirectoryStore } from './inMemoryDirectoryStore'

/** The answer is opaque to the store; the fake keeps the question it answers. */
const answerTo = (question: string) => ({ question }) as unknown as RichTextValue

/** The in-memory fake against the storage port's contract; ids are text that follows the order entries are given in. */
const harness: DirectoryStoreHarness = {
  async seed({ faq = [], resources = [] }) {
    return inMemoryDirectoryStore({
      faq: faq.map(({ question, category, order, hidden }, index) => ({
        entry: { id: String(index + 1), question, answer: answerTo(question), category },
        order,
        hidden,
      })),
      resources: resources.map(({ title, category, order, hidden }, index) => ({
        resource: { id: String(index + 1), title, category, photo: null },
        order,
        hidden,
      })),
    })
  },
}

describeDirectoryStoreContract('the in-memory fake', async () => harness)
