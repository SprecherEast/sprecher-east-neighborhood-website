import { Badge } from '@/platform/ui/Badge'
import { Button } from '@/platform/ui/Button'

import type { DetailsContentProps } from './detailsShared'
import { fieldTarget } from './links'
import { COARSE_TARGET } from './touch'

export function FieldsTab({ model, node: index, onSelect }: DetailsContentProps) {
  const node = model.nodes[index]
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">Fields of {node.name}</caption>
        <thead>
          <tr className="border-b border-border text-xs text-muted-foreground">
            <th scope="col" className="py-1 pr-2 font-medium">
              Field
            </th>
            <th scope="col" className="py-1 pr-2 font-medium">
              Type
            </th>
            <th scope="col" className="py-1 font-medium">
              Points at or allows
            </th>
          </tr>
        </thead>
        <tbody>
          {node.fields.map((field) => {
            const target = fieldTarget(model, field.detail)
            return (
              <tr key={field.name} className="border-b border-border/50 align-top">
                <th scope="row" className="py-1.5 pr-2 font-medium break-words text-foreground">
                  {field.name}{' '}
                  {field.required ? (
                    <Badge variant="status" size="xs">
                      required
                    </Badge>
                  ) : null}
                </th>
                <td className="py-1.5 pr-2 text-muted-foreground">{field.type}</td>
                <td className="py-1.5 break-words text-foreground">
                  {target >= 0 ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      className={`font-normal text-primary-strong underline ${COARSE_TARGET}`}
                      onClick={() => onSelect(target)}
                    >
                      {field.detail}
                    </Button>
                  ) : (
                    field.detail
                  )}
                  {field.notes.length > 0 ? (
                    <span className="block text-xs text-muted-foreground">
                      {field.notes.join(' · ')}
                    </span>
                  ) : null}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

/** The body of the details panel: tabs for the overview, the connections and, for a content type, its fields. */
