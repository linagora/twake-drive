import React, {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useRef,
  useState
} from 'react'

import logger from 'cozy-logger'
import Box from 'cozy-ui/transpiled/react/Box'
import { useI18n } from 'twake-i18n'

import IntentError from './IntentError'

import Loader from '@/components/Loader'

const EmbederLoadError = ({ onReadyToUse, onRetry }) => {
  const { t } = useI18n()

  // The caller keeps its loading state, over the error, until then
  useEffect(() => {
    onReadyToUse()
  }, [onReadyToUse])

  return <IntentError title={t('error.open_file')} onRetry={onRetry} />
}

// The viewer and the OnlyOffice editor stay out of the entry chunks: only the
// OPEN intent downloads them, not the other intents of this page.
const makeEmbeder = () =>
  lazy(async () => {
    try {
      return await import('./Embeder')
    } catch (error) {
      logger.error(error)
      return { default: EmbederLoadError }
    }
  })

const LazyEmbeder = ({ service, onReadyToUse }) => {
  // lazy() keeps its result: a retry needs a new one
  const [Embeder, setEmbeder] = useState(makeEmbeder)
  // The intent throws when it is told twice, by the error then by the viewer
  const isReadyRef = useRef(false)
  const handleReadyToUse = useCallback(() => {
    if (isReadyRef.current) return
    isReadyRef.current = true
    onReadyToUse()
  }, [onReadyToUse])

  return (
    <Suspense
      fallback={
        <Box className="u-flex u-h-100 u-w-100" bgcolor="background.paper">
          <Loader />
        </Box>
      }
    >
      <Embeder
        service={service}
        onReadyToUse={handleReadyToUse}
        onRetry={() => setEmbeder(makeEmbeder())}
      />
    </Suspense>
  )
}

export default LazyEmbeder
