import { Disclosure } from '@/platform/ui/Disclosure'
import { Text } from '@/platform/ui/Text'

/** How many pieces an entry holds, opening to their names */
export function Pieces({ pieces }: { pieces: readonly string[] }) {
  return (
    <Disclosure
      variant="link"
      summary={`${pieces.length} ${pieces.length === 1 ? 'piece' : 'pieces'}`}
    >
      <Text variant="small">{pieces.join(', ')}</Text>
    </Disclosure>
  )
}
