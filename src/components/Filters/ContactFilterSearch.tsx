import React, { type FormEvent, type ReactElement } from 'react'
import Autosuggest from 'react-autosuggest'

import { useI18n } from 'twake-i18n'

import styles from './ContactFilter.styl'
import type { ContactFilterOption } from './ContactFilter.types'
import { ContactFilterSearchInput } from './ContactFilterSearchInput'
import { ContactFilterSuggestion } from './ContactFilterSuggestion'
import { ContactFilterSuggestionsContainer } from './ContactFilterSuggestionsContainer'

interface ContactFilterSearchProps {
  id: string
  inputValue: string
  loading: boolean
  onInputChange: (value: string) => void
  onSelect: (option: ContactFilterOption) => void
  suggestions: ContactFilterOption[]
}

const ContactFilterSearch = ({
  id,
  inputValue,
  loading,
  onInputChange,
  onSelect,
  suggestions
}: ContactFilterSearchProps): ReactElement => {
  const { t } = useI18n()

  const renderSuggestion = (
    option: ContactFilterOption,
    { isHighlighted }: Autosuggest.RenderSuggestionParams
  ): ReactElement => {
    return (
      <ContactFilterSuggestion
        currentUserLabel={t('filters.contact.me')}
        highlighted={isHighlighted}
        option={option}
      />
    )
  }

  const renderSuggestionsContainer = (
    params: Autosuggest.RenderSuggestionsContainerParams
  ): ReactElement => {
    return (
      <ContactFilterSuggestionsContainer
        {...params}
        emptyMessage={t('search.empty.title')}
        loading={loading}
        loadingMessage={t('loading.message')}
      />
    )
  }

  return (
    <Autosuggest<ContactFilterOption, never>
      alwaysRenderSuggestions
      focusInputOnSuggestionClick={false}
      getSuggestionValue={(option: ContactFilterOption): string => option.label}
      highlightFirstSuggestion
      id={id}
      inputProps={{
        autoFocus: true,
        'aria-label': t('search.action'),
        onChange: (
          _event: FormEvent<HTMLElement>,
          { newValue }: Autosuggest.ChangeEvent
        ): void => {
          onInputChange(newValue)
        },
        placeholder: t('search.action'),
        type: 'search',
        value: inputValue
      }}
      onSuggestionSelected={(
        _event: FormEvent<HTMLElement>,
        {
          suggestion
        }: Autosuggest.SuggestionSelectedEventData<ContactFilterOption>
      ): void => {
        onSelect(suggestion)
      }}
      onSuggestionsFetchRequested={() => {}}
      renderInputComponent={ContactFilterSearchInput}
      renderSuggestion={renderSuggestion}
      renderSuggestionsContainer={renderSuggestionsContainer}
      suggestions={suggestions}
      theme={{
        container: 'u-w-100',
        suggestionsContainer: `${styles.suggestionsContainer} u-mt-half`,
        suggestionsList: `${styles.suggestionsList} u-m-0 u-p-0`
      }}
    />
  )
}

export default ContactFilterSearch
