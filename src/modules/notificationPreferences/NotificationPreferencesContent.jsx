import React, { Fragment } from 'react'

import { Check, Icon, InfoOutlined } from '@linagora/twake-icons'
import Alert from 'cozy-ui/transpiled/react/Alert'
import Button from 'cozy-ui/transpiled/react/Buttons'
import CircularProgress from 'cozy-ui/transpiled/react/CircularProgress'
import Divider from 'cozy-ui/transpiled/react/Divider'
import FormControlLabel from 'cozy-ui/transpiled/react/FormControlLabel'
import List from 'cozy-ui/transpiled/react/List'
import ListItem from 'cozy-ui/transpiled/react/ListItem'
import ListItemText from 'cozy-ui/transpiled/react/ListItemText'
import RadioGroup from 'cozy-ui/transpiled/react/RadioGroup'
import Radios from 'cozy-ui/transpiled/react/Radios'
import Switch from 'cozy-ui/transpiled/react/Switch'
import Typography from 'cozy-ui/transpiled/react/Typography'
import useBreakpoints from 'cozy-ui/transpiled/react/providers/Breakpoints'
import { useI18n } from 'twake-i18n'

const FREQUENCIES = ['instant', 'daily', 'weekly']

const ACTIVITIES = [
  { eventName: 'drive.file.updated', localeKey: 'fileUpdated' },
  { eventName: 'drive.file.created', localeKey: 'fileCreated' },
  { eventName: 'drive.folder.created', localeKey: 'folderCreated' },
  { eventName: 'drive.item.opened', localeKey: 'itemOpened' },
  { eventName: 'drive.item.downloaded', localeKey: 'itemDownloaded' }
]

const NotificationPreferencesContent = ({
  isLoaded,
  hasLoadingFailed,
  frequency,
  events,
  onRetry,
  onFrequencyChange,
  onEventChange
}) => {
  const { t } = useI18n()
  const { isMobile } = useBreakpoints()

  if (hasLoadingFailed) {
    return (
      <Alert
        severity="error"
        action={
          <Button
            variant="text"
            label={t('Viewer.loading.retry')}
            onClick={onRetry}
          />
        }
      >
        {t('NotificationPreferences.loadError')}
      </Alert>
    )
  }

  if (!isLoaded) {
    return (
      <div className="u-flex u-flex-justify-center">
        <CircularProgress />
      </div>
    )
  }

  return (
    <>
      <Typography>{t('NotificationPreferences.introduction')}</Typography>
      <Divider className="u-mv-1" />
      <Typography variant="h5" id="notification-preferences-frequency">
        {t('NotificationPreferences.frequency.title')}
      </Typography>
      <RadioGroup
        row={!isMobile}
        aria-labelledby="notification-preferences-frequency"
        value={frequency}
        onChange={event => onFrequencyChange(event.target.value)}
      >
        {FREQUENCIES.map(value => (
          <FormControlLabel
            key={value}
            value={value}
            control={<Radios />}
            label={t(`NotificationPreferences.frequency.${value}`)}
          />
        ))}
      </RadioGroup>
      <Divider className="u-mt-half u-mb-1" />
      <Typography variant="h5">
        {t('NotificationPreferences.activity.title')}
      </Typography>
      <List component="div" disablePadding>
        {ACTIVITIES.map(({ eventName, localeKey }, index) => (
          <Fragment key={eventName}>
            {index > 0 && <Divider />}
            <ListItem
              component="label"
              className="u-c-pointer"
              gutters="disabled"
              ellipsis={false}
            >
              <ListItemText
                primary={t(
                  `NotificationPreferences.activity.${localeKey}.label`
                )}
                secondary={t(
                  `NotificationPreferences.activity.${localeKey}.description`
                )}
              />
              <Switch
                color="primary"
                checked={events[eventName]}
                icon={events[eventName] ? Check : undefined}
                onChange={event =>
                  onEventChange(eventName, event.target.checked)
                }
              />
            </ListItem>
          </Fragment>
        ))}
      </List>
      <div className="u-flex u-flex-items-center u-mt-half">
        <Icon icon={InfoOutlined} className="u-flex-shrink-0" />
        <Typography className="u-ml-half">
          {t('NotificationPreferences.note')}
        </Typography>
      </div>
    </>
  )
}

export default NotificationPreferencesContent
