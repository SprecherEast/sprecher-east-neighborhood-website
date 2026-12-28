import React from 'react'
import { MapPin, Mail } from 'lucide-react'

import { Link } from '@/platform/ui'
import { LogoLink } from '@/platform/ui/Logo'
import { MetaList } from '@/platform/ui/MetaList'
import { Text } from '@/platform/ui/Text'

import { toForumUrl } from '../domain/forum'
import type { FooterContent } from '../domain/nav'
import { CONTACT_PATH } from './headerButtons'

/** The site footer: the editors' links, then the forum link, as the composition root reads them. */
export function SiteFooter({ links, forumAddress }: FooterContent) {
  // One click to the forum from every page, home included (#485)
  const forumUrl = toForumUrl(forumAddress)
  const currentYear = new Date().getFullYear()

  return (
    <footer className="mt-auto border-t border-border bg-surface" data-theme="dark">
      <div className="container py-14 md:py-16">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-3 md:gap-12">
          {/* Brand column */}
          <div className="space-y-4">
            <LogoLink logoClassName="text-2xl" />
            <Text variant="small" className="max-w-xs">
              Connecting neighbors on Madison&apos;s Far East Side.
            </Text>
          </div>

          {/* Quick links column */}
          <div>
            <Text variant="label" as="h2" className="mb-5">
              Quick Links
            </Text>
            <nav aria-label="Footer" className="flex flex-col gap-1">
              {links.map(({ href, label, external }, i) => (
                <Link
                  key={i}
                  href={href}
                  external={external}
                  variant="muted"
                  className="self-start"
                >
                  {label}
                </Link>
              ))}
              {forumUrl && (
                <Link href={forumUrl} external variant="muted" className="self-start">
                  Neighborhood forum
                </Link>
              )}
            </nav>
          </div>

          {/* Contact column */}
          <div>
            <Text variant="label" as="h2" className="mb-5">
              Get in Touch
            </Text>
            <MetaList
              className="text-sm text-muted-foreground"
              items={[
                { icon: <MapPin className="text-primary" />, value: 'Madison, WI' },
                {
                  icon: <Mail className="text-primary" />,
                  value: (
                    <Link href={CONTACT_PATH} variant="muted" className="font-medium">
                      Contact us
                    </Link>
                  ),
                },
              ]}
            />
          </div>
        </div>

        {/* Disclaimer + copyright */}
        <div className="mt-12 border-t border-border pt-8">
          <Text variant="small" className="mb-2">
            This is an unofficial neighborhood site, made with AI tools and reviewed by a neighbor.
          </Text>
          <Text variant="small">&copy; {currentYear} Sprecher East</Text>
        </div>
      </div>
    </footer>
  )
}
