import { Text } from '@/platform/ui/Text'

import type { DetailsContentProps } from './detailsShared'
import { connections, groupByLayer, type Connection } from './links'
import { NodeButton } from './NodeButton'
import type { MapModel } from './model'

function ConnectionGroups({
  model,
  list,
  onSelect,
  empty,
}: {
  model: MapModel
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
          <Text variant="label" as="h5">
            {labels.get(group.layer) ?? group.layer}
          </Text>
          <ul className="mt-1">
            {group.items.map((item) => (
              <li key={item.edge}>
                <NodeButton
                  model={model}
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

export function ConnectionsTab({ model, node, onSelect }: DetailsContentProps) {
  const c = connections(model, node)
  return (
    <div className="flex flex-col gap-4">
      <p className="text-xs text-muted-foreground">
        <strong className="font-semibold text-foreground">Uses</strong> is what this part builds on
        or points at. <strong className="font-semibold text-foreground">Used by</strong> is what
        builds on or points at this part. Press a name to go there.
      </p>
      {c.parent >= 0 ? (
        <div>
          <Text variant="label" as="h5">
            Inside
          </Text>
          <NodeButton model={model} node={c.parent} onSelect={onSelect} />
        </div>
      ) : null}
      <div>
        <Text variant="label" as="h5">
          Uses ({c.uses.length})
        </Text>
        <div className="mt-1">
          <ConnectionGroups
            model={model}
            list={c.uses}
            onSelect={onSelect}
            empty="It does not use anything the map knows about."
          />
        </div>
      </div>
      <div>
        <Text variant="label" as="h5">
          Used by ({c.usedBy.length})
        </Text>
        <div className="mt-1">
          <ConnectionGroups
            model={model}
            list={c.usedBy}
            onSelect={onSelect}
            empty="Nothing the map knows about uses it."
          />
        </div>
      </div>
      {c.children.length > 0 ? (
        <div>
          <Text variant="label" as="h5">
            Contains ({c.children.length})
          </Text>
          <ul className="mt-1">
            {c.children.map((child) => (
              <li key={child}>
                <NodeButton model={model} node={child} onSelect={onSelect} />
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  )
}
