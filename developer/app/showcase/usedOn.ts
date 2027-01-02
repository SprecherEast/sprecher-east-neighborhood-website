import type { HeaderName } from './samples'
import type { MainName } from './shortList'

const SITE = 'https://sprechereast.com'
const EVENT = '/events/groove-glide-at-door-creek-park-jan-22'
const BUDGET_POST = '/posts/the-council-votes-on-the-2027-city-budget-nov-10'

const on = (label: string, path: string) => ({ label, href: `${SITE}${path}` })

/** A page that uses each component, so anyone can open it and see the component at work */
export const USED_ON: Record<MainName | HeaderName, { label: string; href?: string }> = {
  Button: on('Home', '/'),
  Link: on('Event', EVENT),
  Text: on('About', '/about'),
  Badge: on('Budget', BUDGET_POST),
  Card: on('Events', '/events'),
  Form: on('Contact', '/contact'),
  'Form field': on('Contact', '/contact'),
  'Page header': on('Events', '/events'),
  Section: on('About', '/about'),
  'Two columns': on('Event', EVENT),
  Accordion: on('FAQ', '/faq'),
  Menu: on('Top of every page', '/'),
  Tabs: on('Budget', BUDGET_POST),
  'Table of contents': { label: 'posts with three or more headings' },
  'Load more': on('News', '/posts'),
  Alert: on('Past event', '/events/nutcracker-storytime-at-pinney-library-dec-16-2cb44cd9'),
  Toast: on('Budget', BUDGET_POST),
  Dialog: on('About', '/about'),
  // A search for something the site doesn't have, as the page has posts to show without one
  'Empty state': on('A search that finds nothing', '/search?q=zzzz'),
  Image: on('News', '/posts'),
  Map: on('About', '/about'),
  Chart: on('Budget', BUDGET_POST),
  'Rich text': on('Event', EVENT),
  'Photo that fades': on('Home', '/'),
  'Faded backdrop': { label: 'no page yet; an editor can add it to any page' },
  'Title band': on('Event', EVENT),
}
