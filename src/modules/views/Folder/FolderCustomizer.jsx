import React, { lazy, Suspense, useState, useRef } from 'react'

import { useClient, useQuery } from 'cozy-client'
import Backdrop from 'cozy-ui/transpiled/react/Backdrop'
import Buttons from 'cozy-ui/transpiled/react/Buttons'
import CircularProgress from 'cozy-ui/transpiled/react/CircularProgress'
import ColorList, { COLORS } from 'cozy-ui/transpiled/react/ColorList'
import { FixedDialog } from 'cozy-ui/transpiled/react/CozyDialogs'
import Grid from 'cozy-ui/transpiled/react/Grid'
import Tab from 'cozy-ui/transpiled/react/Tab'
import Tabs from 'cozy-ui/transpiled/react/Tabs'
import Typography from 'cozy-ui/transpiled/react/Typography'
import { useAlert } from 'cozy-ui/transpiled/react/providers/Alert'
import { useBreakpoints } from 'cozy-ui/transpiled/react/providers/Breakpoints'
import { useI18n } from 'twake-i18n'

import { CustomizedIcon } from './CustomizedIcon'

import styles from '@/styles/folder-customizer.styl'

import { addRecentIcon } from '@/hooks'
import logger from '@/lib/logger'
import FolderCustomColorPicker from '@/modules/views/Folder/FolderCustomColorPicker'
import {
  buildFileOrFolderByIdQuery,
  buildSharedDriveFileOrFolderByIdQuery
} from '@/queries'

// The icon picker holds its index of ~280 icons: loaded when its tab is opened,
// not with every screen that offers to personalize a folder. A chunk that does
// not load would unmount the app: the dialog stays, without its icons.
const IconPicker = lazy(async () => {
  try {
    const { IconPicker } = await import(
      /* webpackChunkName: "icon-index" */ '@/components/IconPicker/index.jsx'
    )
    return { default: IconPicker }
  } catch (error) {
    logger.warn('The icon picker did not load', error)
    return { default: () => null }
  }
})

export const FolderCustomizerModal = ({ folderId, driveId, onClose }) => {
  const folderQuery = driveId
    ? buildSharedDriveFileOrFolderByIdQuery({ fileId: folderId, driveId })
    : buildFileOrFolderByIdQuery(folderId)
  const result = useQuery(folderQuery.definition, folderQuery.options)
  const { fetchStatus, data: folder } = result

  return fetchStatus !== 'loaded' ? (
    <Backdrop isOver open>
      <CircularProgress
        className="u-primaryContrastTextColor"
        color="inherit"
        size={80}
      />
    </Backdrop>
  ) : (
    <DumbFolderCustomizer folder={folder} driveId={driveId} onClose={onClose} />
  )
}

FolderCustomizerModal.displayName = 'FolderCustomizerModal'

const DumbFolderCustomizer = ({ folder, driveId, onClose }) => {
  const { t } = useI18n()
  const { isDesktop } = useBreakpoints()
  const tabItems = ['colors', 'icons']
  const [selectedColor, setSelectedColor] = useState(
    folder.metadata?.decorations?.color || COLORS[4]
  )
  const [selectedIcon, setSelectedIcon] = useState(
    folder.metadata?.decorations?.icon || null
  )
  const [selectedIconColor, setSelectedIconColor] = useState(
    folder.metadata?.decorations?.icon_color
  )
  const [customColoranchorEl, setCustomColorAnchorEl] = useState(null)
  const [selectedTab, setSelectedTab] = useState(0)
  const { showAlert } = useAlert()
  const client = useClient()
  const iconContainerRef = useRef(null)

  const handleApply = async () => {
    try {
      // Prepare decorations object
      const decorations = {
        ...folder.metadata?.decorations,
        color: selectedColor
      }

      // Only add icon and icon_color if an actual icon is selected (not "none")
      if (selectedIcon && selectedIcon !== 'none') {
        decorations.icon = selectedIcon
        if (selectedIconColor) {
          decorations.icon_color = selectedIconColor
        }
      } else {
        delete decorations.icon
        delete decorations.icon_color
      }

      if (driveId) {
        await client.collection('io.cozy.files', { driveId }).update({
          ...folder,
          metadata: {
            ...folder.metadata,
            decorations
          }
        })
      } else {
        await client.save({
          ...folder,
          metadata: {
            ...folder.metadata,
            decorations
          }
        })
      }

      if (selectedIcon && selectedIcon !== 'none') {
        addRecentIcon(selectedIcon)
      }
    } catch (error) {
      logger.error(`Error while updating folder decoration`, error)
      showAlert({
        message: t('FolderCustomizer.error'),
        severity: 'error'
      })
    } finally {
      onClose()
    }
  }

  return (
    <FixedDialog
      size="small"
      onClose={onClose}
      open={true}
      title={t('FolderCustomizer.title')}
      content={
        <Grid
          container
          wrap="nowrap"
          direction="column"
          className={`u-h-100 ${styles['foldercustomizer-dialog']}`}
        >
          <Grid item className="u-mb-1 u-ta-center">
            <CustomizedIcon
              selectedColor={selectedColor}
              selectedIcon={selectedIcon}
              selectedIconColor={selectedIconColor}
              size={52}
            />
          </Grid>

          <Grid container item justifyContent="center" className="u-mb-1">
            <Tabs
              narrowed
              value={selectedTab}
              textColor="primary"
              indicatorColor="primary"
              onChange={(_, newValue) => setSelectedTab(newValue)}
            >
              {tabItems.map(tabItem => (
                <Tab
                  label={t(`FolderCustomizer.tabs.${tabItem}`)}
                  key={tabItem}
                />
              ))}
            </Tabs>
          </Grid>

          <Grid
            item
            container
            justifyContent="center"
            direction="column"
            className={styles['foldercustomizer-tabs-container']}
          >
            {tabItems[selectedTab] === 'colors' && (
              <Grid item className="u-ta-center u-mt-3-t">
                <Typography
                  variant="h6"
                  className="u-mt-1 u-mb-1-t u-mb-1-half"
                >
                  {t('FolderCustomizer.description')}
                </Typography>
                <ColorList
                  size="medium"
                  customColorProps={{
                    enabled: isDesktop,
                    onClick: ev => setCustomColorAnchorEl(ev.currentTarget)
                  }}
                  selectedColor={selectedColor}
                  onClick={color => setSelectedColor(color)}
                />
                <FolderCustomColorPicker
                  anchorEl={customColoranchorEl}
                  color={selectedColor}
                  onSave={color => {
                    setSelectedColor(color)
                    setCustomColorAnchorEl(null)
                  }}
                  onClose={() => setCustomColorAnchorEl(null)}
                />
              </Grid>
            )}
            {tabItems[selectedTab] === 'icons' && (
              <Grid
                item
                ref={iconContainerRef}
                className={styles['foldercustomizer-icons-container']}
              >
                <Suspense fallback={null}>
                  <IconPicker
                    selectedIcon={selectedIcon}
                    onIconSelect={iconName => setSelectedIcon(iconName)}
                    onIconColorSelect={color => setSelectedIconColor(color)}
                    scrollContainerRef={iconContainerRef}
                  />
                </Suspense>
              </Grid>
            )}
          </Grid>
        </Grid>
      }
      actions={
        <>
          <Buttons
            label={t('FolderCustomizer.cancel')}
            onClick={onClose}
            variant="secondary"
          />
          <Buttons label={t('FolderCustomizer.apply')} onClick={handleApply} />
        </>
      }
    />
  )
}
