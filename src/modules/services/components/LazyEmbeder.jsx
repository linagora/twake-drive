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
const importEmbeder = () => import('./Embeder')

const makeEmbeder = loadEmbeder =>
  lazy(async () => {
    try {
      return await loadEmbeder()
    } catch (error) {
      logger.error(error)
      return { default: EmbederLoadError }
    }
  })

const LazyEmbeder = ({ service, onReadyToUse, load = importEmbeder }) => {
  // lazy() keeps its result: a retry needs a new one
  const [Embeder, setEmbeder] = useState(() => makeEmbeder(load))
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
        onRetry={() => setEmbeder(makeEmbeder(load))}
      />
    </Suspense>
  )
}

/**
 * The service of OPEN, the viewer given by `loadEmbeder` (by default a chunk
 * of its own; the page of OPEN gives the one in its code).
 */
export const createEmbederService = (loadEmbeder = importEmbeder) => {
  const EmbederService = props => <LazyEmbeder {...props} load={loadEmbeder} />
  return EmbederService
}

export default LazyEmbeder
