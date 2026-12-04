import { SHORTCUTS } from './shortcuts'

/** What the help dialog says: how the map is used, and the keyboard shortcuts. */
export function HelpBody() {
  return (
    <div className="flex flex-col gap-4 px-5 py-4 text-sm text-foreground">
      <ul className="list-disc space-y-1 pl-5">
        <li>
          The map opens on the whole site with every domain and its areas around it. Click a closed
          domain or area to open it and see its details; click an open one to see its details, and
          double-click it to close it. Double-click a part or the centre to zoom to it. The
          breadcrumb at the top shows where you are. A dashed ring and a count mean there is more
          inside; an open area spreads its groups around it, each named.
        </li>
        <li>
          Click anything to see its details: what it is, its size, what it uses and what uses it,
          its tables, endpoints and fields, what to watch out for and its issues. Only what it
          touches stays lit; light or moving dashes run along the lines toward what it uses, and
          arrowheads show the way once the map is still.
        </li>
        <li>
          Turn on Database tables or API endpoints to show those parts too; around a selected part
          they fan out, even when their area is closed.
        </li>
        <li>
          Drag the background to pan, and scroll or pinch to zoom; click empty space to clear what
          is selected, and double-click it to fit the whole map. Drag a part to move it with what is
          open under it, and it stays where you drop it; right-click a part to pin or unpin it, and
          a small dot marks a pinned one. The overview at the bottom right shows the whole map, and
          a click or a drag in it moves the view. In 3D, drag to orbit.
        </li>
        <li>
          Organic lets the map settle by itself; Mind map puts each level on a ring around the root.
          The map follows your device’s light or dark setting.
        </li>
        <li>
          Click a domain chip to hide or show that domain; Shift-click a domain chip to show it
          alone.
        </li>
        <li>
          Search to find any part: the arrow keys move through the results and Enter picks one.
        </li>
        <li>To trace a path, select a part, press T, then pick another part.</li>
        <li>
          Single-key shortcuts can be turned off under View, if they get in the way of speech input
          or another tool.
        </li>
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
