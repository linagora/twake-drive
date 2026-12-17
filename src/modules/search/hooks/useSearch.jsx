import { useState, useEffect, useMemo, useRef } from 'react'

import { useClient } from 'cozy-client'

import useDebounce from '@/hooks/useDebounce'
import logger from '@/lib/logger'
import {
  indexFiles,
  isStackSearchUnavailable,
  searchFilesOnStack
} from '@/modules/search/components/helpers'

const toSuggestion = result => ({
  id: result.id,
  title: result.name,
  subtitle: result.path,
  url: result.url,
  parentUrl: result.parentUrl,
  openOn: result.openOn,
  type: result.type,
  mime: result.mime,
  class: result.class,
  snippet: result.snippet ?? null
})

/**
 * Searches the files with the stack, or with a local index of all the files
 * when the stack cannot search.
 */
const useSearch = (searchTerm, { limit = 10 } = {}) => {
  const client = useClient()
  const [allSuggestions, setAllSuggestions] = useState([])
  const [suggestions, setSuggestions] = useState([])
  const [stackCursor, setStackCursor] = useState(null)
  const [fuzzy, setFuzzy] = useState(null)
  const [isBusy, setBusy] = useState(true)
  const [query, setQuery] = useState('')

  const debouncedSearchTerm = useDebounce(searchTerm, {
    delay: 500,
    ignore: searchTerm === ''
  })
  // The results of an older search are dropped when they come after a newer one
  const latestTerm = useRef('')

  // The local index downloads all the files: it is only built when the stack
  // cannot search
  const makeIndexes = async () => {
    if (isStackSearchUnavailable() && !fuzzy) {
      setFuzzy(await indexFiles(client))
    }
  }

  useEffect(() => {
    latestTerm.current = debouncedSearchTerm

    const searchLocally = async value => {
      let currentFuzzy = fuzzy
      if (currentFuzzy == null) {
        currentFuzzy = await indexFiles(client)
        setFuzzy(currentFuzzy)
      }
      return currentFuzzy.search(value).map(toSuggestion)
    }

    const fetchSuggestions = async value => {
      setBusy(true)
      let page
      try {
        page = await searchFilesOnStack(client, value, { limit })
      } catch (err) {
        logger.error(
          'Stack search failed, falling back on the local index',
          err
        )
      }
      const results = page ? null : await searchLocally(value)
      if (latestTerm.current !== value) return

      setQuery(value)
      if (page) {
        setAllSuggestions([])
        setStackCursor(page.cursor)
        setSuggestions(page.files.map(toSuggestion))
      } else {
        setStackCursor(null)
        setAllSuggestions(results)
        setSuggestions(results.slice(0, limit))
      }
      setBusy(value === '') // To prevent empty state to appear at the first search
    }

    if (debouncedSearchTerm !== '') {
      fetchSuggestions(debouncedSearchTerm)
    } else {
      // eslint-disable-next-line react-hooks/immutability
      clearSuggestions()
    }
  }, [client, debouncedSearchTerm, fuzzy, limit])

  const hasSuggestions = useMemo(() => suggestions.length > 0, [suggestions])

  const hasMore = useMemo(
    () => !!stackCursor || suggestions.length < allSuggestions.length,
    [stackCursor, suggestions, allSuggestions]
  )

  const fetchMore = async () => {
    if (!stackCursor) {
      setSuggestions(allSuggestions.slice(0, suggestions.length + limit))
      return
    }
    try {
      const page = await searchFilesOnStack(client, query, {
        limit,
        cursor: stackCursor
      })
      if (latestTerm.current !== query) return
      // null: the stack can no longer search, so there is no next page
      setStackCursor(page?.cursor ?? null)
      if (page) {
        setSuggestions(prev => [...prev, ...page.files.map(toSuggestion)])
      }
    } catch (err) {
      logger.error('The search failed', err)
    }
  }

  const clearSuggestions = () => {
    setBusy(true)
    setQuery('')
    setStackCursor(null)
    setAllSuggestions([])
    setSuggestions([])
  }

  return {
    suggestions,
    hasSuggestions,
    hasMore,
    isBusy,
    query,
    makeIndexes,
    fetchMore
  }
}

export default useSearch
