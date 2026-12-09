import PropTypes from 'prop-types'
import React from 'react'

import { CozyProvider } from 'cozy-client'
import { I18n } from 'twake-i18n'

import { DeferredDataProxy } from '@/lib/DeferredDataProxy'

const IntentProvider = ({
  client,
  lang,
  polyglot,
  dictRequire,
  sharingProvider: Sharing,
  children
}) => {
  // The page gives cozy-sharing's provider (or DeferredSharingProvider), so
  // that this module brings in neither: a page has only the one it uses
  return (
    <I18n lang={lang} polyglot={polyglot} dictRequire={dictRequire}>
      <CozyProvider client={client}>
        <DeferredDataProxy>
          <Sharing doctype="io.cozy.files" documentType="Files">
            {children}
          </Sharing>
        </DeferredDataProxy>
      </CozyProvider>
    </I18n>
  )
}

IntentProvider.propTypes = {
  client: PropTypes.object.isRequired,
  lang: PropTypes.string.isRequired,
  polyglot: PropTypes.object,
  dictRequire: PropTypes.func,
  sharingProvider: PropTypes.elementType.isRequired
}

export default IntentProvider
