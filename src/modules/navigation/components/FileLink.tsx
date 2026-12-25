import React, { forwardRef } from 'react'
import { Link } from 'react-router-dom'

import type { LinkResult } from '@/modules/navigation/hooks/useFileLink'

interface FileLinkProps extends React.AnchorHTMLAttributes<HTMLAnchorElement> {
  link: LinkResult
  children: React.ReactNode
}

const FileLink = forwardRef<HTMLAnchorElement, FileLinkProps>(
  function FileLinkComponent({ link, children, ...props }, ref) {
    const staysOnPage = link.unavailable || link.isPending
    const openInNewTab = link.openInNewTab
      ? { target: '_blank', rel: 'noopener noreferrer' }
      : {}

    if (link.app === 'drive') {
      return (
        <Link
          to={link.to}
          {...openInNewTab}
          {...props}
          ref={ref}
          aria-disabled={link.unavailable || undefined}
          onClick={
            staysOnPage
              ? (evt): void => {
                  evt.preventDefault()
                  props.onClick?.(evt)
                }
              : props.onClick
          }
        >
          {children}
        </Link>
      )
    }

    return (
      <a href={link.href} {...openInNewTab} {...props} ref={ref}>
        {children}
      </a>
    )
  }
)

export { FileLink }
