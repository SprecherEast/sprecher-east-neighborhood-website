import { SHORTCUTS } from './shortcuts'

/** What the help dialog says: how the map is used, and the keyboard shortcuts. */
export function HelpBody() {
  return (
    <div className="flex flex-col gap-4 px-5 py-4 text-sm text-foreground">
      <ul className="list-disc space-y-1 pl-5">
        <li>
          Drag the background to pan. Scroll or pinch to zoom toward the pointer or your fingers.
        </li>
        <li>
          Hover a part for a short description. Click it for details, with tabs for the overview,
          its connections and its fields.
        </li>
        <li>Double-click (or double-tap) a group to fold or unfold what is inside it.</li>
        <li>
          Drag a part to pull it away: what it links to follows a little, and it springs back when
          you let go. Switch on “Keep parts where I drop them” to pin it instead; right-click or
          Unpin frees it.
        </li>
        <li>
          Switch relationships and modules on and off in the controls. “Only”, or Shift-click on a
          switch, shows one module alone.
        </li>
        <li>To trace a path, select a part, press T, then pick another part.</li>
        <li>
          The panels can be dragged by their title bar, resized by their inner edge, reduced and
          closed.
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
