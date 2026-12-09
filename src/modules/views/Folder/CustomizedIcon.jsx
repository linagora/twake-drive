import React, { useEffect, useState } from 'react'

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
// lists, are at hand. Any other icon a user picked for a folder is looked up in
// the icon picker's index of ~280 icons, loaded the first time one is shown: a
// list without such a folder (the intents' file picker, most of the time) does
// not download it.
const APP_FOLDER_ICONS = { CalendarToday, Discuss, Email, Videos }

let iconIndex = null
const loadIconIndex = () =>
  import(
    /* webpackChunkName: "icon-index" */ '@/components/IconPicker/IconIndex'
  ).then(module => (iconIndex = module))

const resolveIcon = name =>
  !name ? null : APP_FOLDER_ICONS[name] || iconIndex?.getIcon(name) || null

export const useFolderIcon = name => {
  const [icon, setIcon] = useState(() => resolveIcon(name))
  useEffect(() => {
    const now = resolveIcon(name)
    setIcon(() => now)
    if (now || !name || iconIndex) return
    let cancelled = false
    const load = async () => {
      try {
        await loadIconIndex()
        if (!cancelled) setIcon(() => resolveIcon(name))
      } catch (error) {
        logger.error(`Could not load the icon ${name} of a folder`, error)
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [name])
  return icon
}

export const CustomizedIcon = ({
  selectedColor = '#46a2ff',
  selectedIcon,
  selectedIconColor,
  size
}) => {
  const icon = useFolderIcon(selectedIcon)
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
          <Icon icon={icon} color={selectedIconColor} size={size / 2.5 || 16} />
        }
      />
    </div>
  )
}
