import React, { useCallback, useEffect, useState } from 'react'

import { useClient } from 'cozy-client'
import logger from 'cozy-logger'
import Box from 'cozy-ui/transpiled/react/Box'
import AlertProvider from 'cozy-ui/transpiled/react/providers/Alert'
import { BreakpointsProvider } from 'cozy-ui/transpiled/react/providers/Breakpoints'
import CozyTheme from 'cozy-ui-plus/dist/providers/CozyTheme'

import { getIntentData, getPickerNavigationConfig } from './intentConfig'

import {
  isFileNavigationIntent,
  isOpenIntent,
  startIntent,
  takeEarlyIntent
} from '@/modules/services/startIntent'

const IntentHandler = ({ intentId }) => {
  const client = useClient()

  // Show the intent's loading theme until handshake and folder resolution finish.
  const [state, setState] = useState({
    component: null,
    service: null,
    intent: null,
    pickerConfig: null
  })

  const ServiceComponent = state.component
  const handleReadyToUse = useCallback(
    () => state.service?.notifyReadyToUse(),
    [state.service]
  )

  // The iframe handshake is external I/O: the page starts it as soon as its
  // script runs (startIntentEarly), else it starts after mount for this intent.
  useEffect(() => {
    // A late handshake must not start an upload for a replaced or unmounted intent.
    let isActive = true
    const started =
      takeEarlyIntent(client, intentId) ?? startIntent(client, intentId)
    const showIntent = async () => {
      try {
        const intent = await started.intent
        if (isActive) setState(currentState => ({ ...currentState, intent }))
      } catch {
        // reported with ready
      }
    }
    const showService = async () => {
      try {
        const result = await started.ready
        if (isActive) setState(result)
      } catch (error) {
        if (!isActive) return
        logger.error(error)
        started.getService()?.throw(new Error(error?.message || String(error)))
      }
    }
    showIntent()
    showService()
    return () => {
      isActive = false
    }
  }, [client, intentId])

  const content = ServiceComponent ? (
    <ServiceComponent
      service={state.service}
      intent={state.intent}
      filePickerConfig={state.pickerConfig}
      moveIntentConfig={state.pickerConfig}
      onReadyToUse={handleReadyToUse}
    />
  ) : (
    <Box className="u-h-100 u-w-100" bgcolor="background.paper" />
  )

  // The viewer of Embeder reads the theme, the breakpoints and the alerts
  if (isOpenIntent(state.intent)) {
    return (
      <CozyTheme className="u-h-100 u-w-100" ignoreItself={false}>
        <BreakpointsProvider>
          <AlertProvider>{content}</AlertProvider>
        </BreakpointsProvider>
      </CozyTheme>
    )
  }

  if (!isFileNavigationIntent(state.intent)) return content

  const serviceData = state.service?.getData?.()
  const { type: themeType } = (
    state.pickerConfig ||
    getPickerNavigationConfig(
      getIntentData(state.intent, serviceData) || {},
      []
    )
  ).theme

  return (
    <CozyTheme
      className="u-h-100 u-w-100"
      type={themeType}
      ignoreItself={false}
    >
      <BreakpointsProvider parentBasedIframe>
        <AlertProvider>{content}</AlertProvider>
      </BreakpointsProvider>
    </CozyTheme>
  )
}

export default IntentHandler
