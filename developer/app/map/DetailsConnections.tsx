import { Text } from '@/platform/ui/Text'

import type { DetailsContentProps } from './detailsShared'
import { connections, groupByLayer, type Connection } from './links'
import { NodeButton } from './NodeButton'
import type { MapModel } from './model'
import type { Styles } from './style'
import { StripeSwatch } from './Swatches'

function ConnectionGroups({
  model,
  styles,
  list,
  onSelect,
  empty,
}: {
  model: MapModel
  styles: Styles
  list: readonly Connection[]
  onSelect: (n: number) => void
  empty: string
}) {
  if (list.length === 0) return <p className="text-sm text-muted-foreground">{empty}</p>
  const labels = new Map(model.graph.layers.map((l) => [l.key, l.label]))
  return (
    <div className="flex flex-col gap-3">
      {groupByLayer(model, list).map((group) => (
        <div key={group.layer}>
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <StripeSwatch
              dash={styles.layers[group.layer]?.dash ?? 'solid'}
              token={styles.layers[group.layer]?.token ?? 'primary'}
              className="w-5"
            />
            {labels.get(group.layer) ?? group.layer}
          </p>
          <ul className="mt-1">
            {group.items.map((item) => (
              <li key={item.edge}>
                <NodeButton
                  model={model}
                  styles={styles}
                  node={item.other}
                  onSelect={onSelect}
                  note={model.edges[item.edge].type}
                />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  )
}

export function ConnectionsTab({ model, styles, node, onSelect }: DetailsContentProps) {
  const c = connections(model, node)
  return (
    <div className="flex flex-col gap-4">
      <p className="text-xs text-muted-foreground">
        <strong className="font-semibold text-foreground">→ Uses</strong> is what this part builds
        on. <strong className="font-semibold text-foreground">← Used by</strong> is what builds on
        it.
      </p>
      {c.parent >= 0 ? (
        <div>
          <Text variant="label" as="h5">
            Inside
          </Text>
          <NodeButton model={model} styles={styles} node={c.parent} onSelect={onSelect} />
        </div>
      ) : null}
      <div>
        <Text variant="label" as="h5">
          → Uses <span className="ml-1 text-foreground tabular-nums">{c.uses.length}</span>
        </Text>
        <div className="mt-1">
          <ConnectionGroups
            model={model}
            styles={styles}
            list={c.uses}
            onSelect={onSelect}
            empty="It does not use anything the map knows about."
          />
        </div>
      </div>
      <div>
        <Text variant="label" as="h5">
          ← Used by <span className="ml-1 text-foreground tabular-nums">{c.usedBy.length}</span>
        </Text>
        <div className="mt-1">
          <ConnectionGroups
            model={model}
            styles={styles}
            list={c.usedBy}
            onSelect={onSelect}
            empty="Nothing the map knows about uses it."
          />
        </div>
      </div>
      {c.children.length > 0 ? (
        <div>
          <Text variant="label" as="h5">
            Contains <span className="ml-1 text-foreground tabular-nums">{c.children.length}</span>
          </Text>
          <ul className="mt-1">
            {c.children.map((child) => (
              <li key={child}>
                <NodeButton model={model} styles={styles} node={child} onSelect={onSelect} />
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  )
}
