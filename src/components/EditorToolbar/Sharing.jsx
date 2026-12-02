import React, { useState, useCallback } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

import { Icon, Share } from '@linagora/twake-icons'
import { deconstructRedirectLink } from 'cozy-client'
import flag from 'cozy-flags'
import { ShareButton, ShareModal, SharedRecipients } from 'cozy-sharing'
import IconButton from 'cozy-ui/transpiled/react/IconButton'
import useBreakpoints from 'cozy-ui/transpiled/react/providers/Breakpoints'

import { getSharingsRootRoute } from '@/modules/views/Sharings/routes'

/**
 * @param {object} props
 * @param {object} props.file - The io.cozy.files document
 * @param {Function} [props.onLeave] - Called instead of going to the sharings once the user leaves the sharing
 */
const Sharing = ({ file, onLeave }) => {
  const [showShareModal, setShowShareModal] = useState(false)
  const { isMobile } = useBreakpoints()
  const navigate = useNavigate()
  const { search } = useLocation()

  const toggleShareModal = useCallback(
    () => setShowShareModal(v => !v),
    [setShowShareModal]
  )

  const handleRevokeSuccess = () => {
    if (onLeave) return onLeave()
    const redirectLink = new URLSearchParams(search).get('redirectLink')
    let fromPathname = ''
    try {
      const { slug, hash } = deconstructRedirectLink(redirectLink)
      if (slug === 'drive' && hash) fromPathname = hash
    } catch {
      // No or invalid redirect link: back to the default sharings tab
    }

    navigate(getSharingsRootRoute(fromPathname), { replace: true })
  }

  return (
    <>
      {isMobile ? (
        <IconButton
          data-testid="onlyoffice-sharing-icon"
          onClick={toggleShareModal}
          size="medium"
        >
          <Icon icon={Share} />
        </IconButton>
      ) : (
        <>
          <SharedRecipients
            docId={file._id}
            size={32}
            onClick={toggleShareModal}
          />
          <ShareButton
            data-testid="onlyoffice-sharing-button"
            docId={file._id}
            onClick={toggleShareModal}
          />
        </>
      )}
      {showShareModal && (
        <ShareModal
          enableActivityReport={
            flag('drive.public_link_events.enabled') === true
          }
          document={file}
          documentType="Files"
          sharingDesc={file.name}
          onClose={toggleShareModal}
          onRevokeSuccess={handleRevokeSuccess}
          autoOpenShareRestriction={flag('sharing.auto-open-settings.enabled')}
        />
      )}
    </>
  )
}

export default React.memo(Sharing)
