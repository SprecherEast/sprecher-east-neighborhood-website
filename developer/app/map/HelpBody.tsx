import { SHORTCUTS } from './shortcuts'

/** What the help dialog says: how the map is used, and the keyboard shortcuts. */
export function HelpBody() {
  return (
    <div className="flex flex-col gap-4 px-5 py-4 text-sm text-foreground">
      <ul className="list-disc space-y-1 pl-5">
        <li>
          The map opens on the areas, one circle each, sized by how many parts it holds. Click or
          tap an area to open it in place; the breadcrumb at the top closes it again.
        </li>
        <li>
          Click a part to focus it: only the parts it uses and that use it stay lit, light runs
          along the lines toward what it uses, and the details list them in tabs.
        </li>
        <li>
          Drag the background to pan, and scroll or pinch to zoom. In 3D, drag the background to
          orbit.
        </li>
        <li>
          Drag a part to pull its links along; it settles when you let go. Switch on “Keep parts
          where I drop them” to pin it there, and Unpin frees every part.
        </li>
        <li>
          Switch relationships and areas on and off in the controls. “Only”, or Shift-click on a
          switch, shows one area alone.
        </li>
        <li>Search to find a part: picking a result opens its area and flies to it.</li>
        <li>To trace a path, select a part, press T, then pick another part.</li>
      </ul>
      <table className="w-full text-left">
        <caption className="sr-only">Keyboard shortcuts</caption>
        <tbody>
          {SHORTCUTS.map((s) => (
            <tr key={s.keys} className="border-b border-border/50 align-top">
              <th
                scope="row"
                className="py-1 pr-3 font-mono text-xs font-semibold whitespace-nowrap"
              >
                {s.keys}
              </th>
              <td className="py-1">{s.does}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
