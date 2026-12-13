import React from 'react'

/*
 * Marks the tabs a link names while the page is still arriving (#1844). Kept as text, because it
 * runs as it is, before any of the page's code: it reads the `#…` part of the address once, then,
 * as each piece of the page is read, looks for the tab's link target (`data-tab-target`, rendered
 * first inside the tabs by `Tabs.client.tsx`) and writes its number on the tabs as
 * `data-tab-open`. A watcher on the page's pieces is answered before the browser draws them, so the
 * mark is there before the first panel shows, and `theme/tabs.css` shows the tab it names.
 * Browsers mark the link's target (`:target`) only once enough of the page has arrived, too late on
 * a slow first load: the first tab showed until then. After the whole page is read the watcher
 * stops; from then on the tabs' own script is in charge.
 */
export const TAB_LINK_SCRIPT = `(function () {
  var name;
  try { name = decodeURIComponent(location.hash.slice(1)); } catch (error) { return; }
  if (!name || !window.MutationObserver) return;
  var mark = function () {
    var target = document.getElementById(name);
    if (!target || !target.hasAttribute('data-tab-target') || !target.parentElement) return false;
    target.parentElement.setAttribute('data-tab-open', target.getAttribute('data-tab-target'));
    return true;
  };
  var watcher = new MutationObserver(function () { if (mark()) watcher.disconnect(); });
  watcher.observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener('DOMContentLoaded', function () { mark(); watcher.disconnect(); }, { once: true });
})();`

/**
 * The script above, as the root layout's `<head>` holds it, so it runs before the page's body
 * arrives. A plain script on purpose: `next/script`'s `beforeInteractive` runs an inline script
 * only once the framework's own code has loaded, which is the wait this script exists to skip.
 */
export function TabLinkScript() {
  // No id: a tab named "Link" would take `tab-link`, and the script would stand in for its target
  return <script dangerouslySetInnerHTML={{ __html: TAB_LINK_SCRIPT }} />
}
