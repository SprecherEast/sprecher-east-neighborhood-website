import React from 'react'
import Script from 'next/script'

import { defaultTheme, themeLocalStorageKey } from './theme'

/**
 * The script itself, as text. A layout that can't have even a slow first load show the wrong theme puts it in its
 * `<head>` as a plain script (the developer pages do, #1531): `next/script` runs an inline `beforeInteractive` one
 * only once the framework's code has loaded (`TabLinkScript.tsx` says the same).
 */
export const THEME_SCRIPT = `
  (function() {
    var key = ${JSON.stringify(themeLocalStorageKey)};
    var defaultTheme = ${JSON.stringify(defaultTheme)};
    var stored = null;
    try { stored = localStorage.getItem(key); } catch(e) {}
    if (stored === 'dark' || stored === 'light') {
      document.documentElement.setAttribute('data-theme', stored);
    } else {
      var prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
      document.documentElement.setAttribute('data-theme', prefersDark ? 'dark' : defaultTheme);
    }
  })();
`

/**
 * Sets `data-theme` on <html> as soon as the framework's code has loaded. On a slow first load the page can paint
 * before that, so a dark visit may show light first (#421); `THEME_SCRIPT` as a plain script does not wait.
 */
export const InitTheme: React.FC = () => {
  return (
    // The rule predates the App Router: there, beforeInteractive belongs in the root layout, which
    // is where this renders (app/(frontend)/layout.tsx)
    // eslint-disable-next-line @next/next/no-before-interactive-script-outside-document
    <Script
      dangerouslySetInnerHTML={{
        __html: THEME_SCRIPT,
      }}
      id="theme-init"
      strategy="beforeInteractive"
    />
  )
}
