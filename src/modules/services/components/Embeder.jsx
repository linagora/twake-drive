import React, { Suspense, lazy } from 'react'
import { HashRouter, Routes, Route } from 'react-router-dom'

import CircularProgress from 'cozy-ui/transpiled/react/CircularProgress'
import 'cozy-ui-plus/dist/stylesheet.css'
import 'cozy-viewer/dist/stylesheet.css'
import { translate } from 'twake-i18n'

import IntentError from './IntentError'

import { ROUTER_FUTURE_FLAGS } from '@/constants/config'
import '@/lib/pdfjsWorker'
import FileOpenerExternal from '@/modules/viewer/FileOpenerExternal'

// The OnlyOffice editor, loaded when an Office file opens: a PDF or an image
// does not wait for it.
const OnlyOfficeView = lazy(
  () =>
    import(
      /* webpackChunkName: "intent-onlyoffice" */ '@/modules/views/OnlyOffice'
    )
)
const OnlyOfficePaywallView = lazy(
  () =>
    import(
      /* webpackChunkName: "intent-onlyoffice-paywall" */ '@/modules/views/OnlyOffice/OnlyOfficePaywallView'
    )
)

const centered =
  'u-pos-absolute u-top-0 u-bottom-0 u-left-0 u-right-0 u-flex u-flex-items-center u-flex-justify-center'

// Where FileOpenerExternal sends an Office file. Always mounted: the editor
// stays when the frame gets too narrow to open it.
const OFFICE_PATHS = ['onlyoffice/:fileId', 'onlyoffice/:driveId/:fileId']

class Embeder extends React.Component {
  constructor(props) {
    super(props)

    this.state = {
      loading: true
    }
  }

  componentDidMount() {
    this.fetchFileUrl()
  }

  async fetchFileUrl() {
    const { service } = this.props

    try {
      const { id } = service.getData()
      if (!id) throw new Error('id is required')
      this.setState({ fileId: id, loading: false })
    } catch (error) {
      this.setState({ error, loading: false })
      // The caller keeps its loading state, over the error, until then
      this.props.onReadyToUse()
    }
  }

  render() {
    const { service, t } = this.props

    if (this.state.error) return <IntentError title={t('error.open_file')} />

    return (
      <div>
        {this.state.loading && (
          <div className="u-pos-absolute u-top-0 u-bottom-0 u-left-0 u-right-0 u-flex u-flex-items-center u-flex-justify-center">
            <CircularProgress
              className="u-primaryContrastTextColor"
              color="inherit"
              size={80}
            />
          </div>
        )}
        {this.state.fileId && (
          <HashRouter future={ROUTER_FUTURE_FLAGS}>
            <Routes>
              <Route
                path="/"
                element={
                  <FileOpenerExternal
                    service={service}
                    fileId={this.state.fileId}
                    onReadyToUse={this.props.onReadyToUse}
                  />
                }
              />
              {OFFICE_PATHS.map(path => (
                <Route
                  key={path}
                  path={path}
                  element={
                    <Suspense
                      fallback={
                        <div className={centered}>
                          <CircularProgress size={80} />
                        </div>
                      }
                    >
                      <OnlyOfficeView
                        isInIntent
                        onIntentEnd={() => service.terminate()}
                      />
                    </Suspense>
                  }
                >
                  <Route
                    path="paywall"
                    element={
                      <Suspense fallback={null}>
                        <OnlyOfficePaywallView />
                      </Suspense>
                    }
                  />
                </Route>
              ))}
            </Routes>
          </HashRouter>
        )}
      </div>
    )
  }
}

export default translate()(Embeder)
