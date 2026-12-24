import React, { lazy, Suspense } from 'react'

import {
  CalendarToday,
  Discuss,
  Email,
  Icon,
  Videos
} from '@linagora/twake-icons'

import ColoredFolder from './ColoredFolder'

import IconStack from '@/components/IconStack'
import logger from '@/lib/logger'

// The icons of the app folders (see findAppFolderIcon), shown in most file
// lists, are at hand. Any other icon a user picked comes from the icon
// picker's index of ~280 icons, loaded the first time one is shown. A chunk
// that does not load would unmount the list: the folder stays, without its icon.
const APP_FOLDER_ICONS = { CalendarToday, Discuss, Email, Videos }

const IndexedIcon = lazy(async () => {
  try {
    const { getIcon } = await import(
      /* webpackChunkName: "icon-index" */ '@/components/IconPicker/IconIndex'
    )
    return {
      default: ({ name, ...props }) => <Icon icon={getIcon(name)} {...props} />
    }
  } catch (error) {
    logger.warn('The index of icons did not load', error)
    return { default: () => null }
  }
})

export const CustomizedIcon = ({
  appIcon,
  selectedColor = '#46a2ff',
  selectedIcon,
  selectedIconColor,
  size
}) => {
  const iconProps = { color: selectedIconColor, size: size / 2.5 || 16 }
  return (
    <div>
      <IconStack
        offset={{ vertical: '3%' }}
        backgroundIcon={
          <div
            className="u-pos-relative u-dib"
            style={{
              width: size,
              height: size
            }}
          >
            <ColoredFolder
              color={selectedColor}
              width={size || 32}
              height={size || 32}
            />
          </div>
        }
        foregroundIcon={
          appIcon ??
          (APP_FOLDER_ICONS[selectedIcon] ? (
            <Icon icon={APP_FOLDER_ICONS[selectedIcon]} {...iconProps} />
          ) : (
            typeof selectedIcon === 'string' && (
              <Suspense fallback={null}>
                <IndexedIcon name={selectedIcon} {...iconProps} />
              </Suspense>
            )
          ))
        }
      />
    </div>
  )
}
