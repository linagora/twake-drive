import React from 'react'

import { Icon, LinkOut } from '@linagora/twake-icons'
import { useClient } from 'cozy-client'
import IconButton from 'cozy-ui/transpiled/react/IconButton'
import { useI18n } from 'twake-i18n'

import { makeDriveFileWebLink } from '@/modules/views/editor/helpers'

/**
 * @param {object} props
 * @param {string} props.fileId - Id of the file
 * @param {string} [props.className] - The color of the icon, on a dark toolbar
 */
const OpenInNewTabButton = ({ fileId, className }) => {
  const client = useClient()
  const { t } = useI18n()
  const label = t('OpenInNewTabButton.label')
  const href = makeDriveFileWebLink(client, fileId)

  return (
    <IconButton
      component="a"
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      title={label}
      className={className}
      data-testid="open-in-new-tab-button"
    >
      <Icon icon={LinkOut} />
    </IconButton>
  )
}

export default OpenInNewTabButton
