/* eslint-disable import/order */

// cozy-ui css import should be done before any other import
// otherwise the themes will not be supplied and the app crashes
import 'cozy-ui/transpiled/react/stylesheet.css'
import 'cozy-ui/dist/cozy-ui.utils.min.css'
import 'cozy-ui-plus/dist/stylesheet.css'
import 'cozy-viewer/dist/stylesheet.css'
import 'cozy-bar/dist/stylesheet.css'
import 'cozy-sharing/dist/stylesheet.css'

import '@/lib/pdfjsWorker'

import React from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router-dom'

import CozyClient, { models } from 'cozy-client'
import getSharedDocument from 'cozy-sharing/dist/getSharedDocument'
import CozyTheme from 'cozy-ui-plus/dist/providers/CozyTheme'
import { I18n } from 'twake-i18n'

import AppRouter from './components/AppRouter'

import App from '@/components/App/App'
import ErrorShare from '@/components/Error/ErrorShare'
import { replaceLocation } from '@/hooks/helpers'
import appMetadata from '@/lib/appMetadata'
import { schema } from '@/lib/doctypes'
import { getI18nOverrides, makePolyglot } from '@/lib/i18nOverrides'
import logger from '@/lib/logger'
import { joinPath } from '@/lib/path'
import { getQueryParameter } from '@/lib/react-cozy-helpers'
import registerClientPlugins from '@/lib/registerClientPlugins'
import { loadLocales } from '@/locales'
import { isProtectedPointer } from '@/modules/externalApps/pointerApps'
import PublicFileUnavailable from '@/modules/public/PublicFileUnavailable'
import configureStore from '@/store/configureStore'
import styles from '@/styles/main.styl'

import { getPublicPageLocale } from './localeHelper'
import { ROUTER_FUTURE_FLAGS } from '@/constants/config'

const renderUnavailable = ({ lang, dictRequire, root, isProtected = false }) =>
  createRoot(root).render(
    <I18n lang={lang} dictRequire={dictRequire} overrides={getI18nOverrides()}>
      <CozyTheme ignoreCozySettings className="u-w-100">
        <main className={styles['center-layout']}>
          {isProtected ? (
            <PublicFileUnavailable messageKey="FileOpenerExternal.unavailable" />
          ) : (
            <ErrorShare errorType="public_unshared" />
          )}
        </main>
      </CozyTheme>
    </I18n>
  )

const init = async () => {
  const root = document.querySelector('[role=application]')
  const dataset = JSON.parse(root.dataset.cozy)
  const lang = getPublicPageLocale(dataset)
  const { sharecode, isOnlyOfficeDocShared, onlyOfficeDocId, username } =
    getQueryParameter()

  const sharedOfficeFileId =
    isOnlyOfficeDocShared === 'true' ? onlyOfficeDocId : null
  const protocol = window.location ? window.location.protocol : 'https:'
  const cozyUrl = `${protocol}//${dataset.domain}`

  const client = new CozyClient({
    uri: cozyUrl,
    token: sharecode,
    appMetadata,
    schema,
    useCustomStore: true
  })
  registerClientPlugins(client)

  const dictRequire = await loadLocales(lang)
  const polyglot = makePolyglot(lang, dictRequire)

  const store = configureStore({
    client,
    t: polyglot.t.bind(polyglot)
  })

  try {
    const { id: sharedDocumentId, isReadOnly } = await getSharedDocument(client)

    // In the case of a shared folder, we want to get the id of the only office file,
    // not the id of the shared document (that is the folder)
    const { data } = await client
      .collection('io.cozy.files')
      .get(sharedOfficeFileId || sharedDocumentId)

    if (isProtectedPointer(data)) {
      renderUnavailable({ lang, dictRequire, root, isProtected: true })
      return
    }

    if (models.file.isNote(data)) {
      replaceLocation(
        await models.note.fetchURL(client, data, {
          pathname: joinPath(location.pathname, '')
        })
      )
    } else {
      createRoot(root).render(
        <App
          isPublic
          lang={lang}
          polyglot={polyglot}
          client={client}
          store={store}
        >
          <HashRouter future={ROUTER_FUTURE_FLAGS}>
            <AppRouter
              isReadOnly={Boolean(isReadOnly)}
              username={username}
              data={data}
              sharedOfficeFileId={sharedOfficeFileId}
              sharedDocumentId={sharedDocumentId}
            />
          </HashRouter>
        </App>
      )
    }
  } catch (e) {
    logger.warn(e)
    renderUnavailable({ lang, dictRequire, root })
  }
}

document.addEventListener('DOMContentLoaded', init)
