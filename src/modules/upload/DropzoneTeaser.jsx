import React from 'react'

import { Icon, Upload } from '@linagora/twake-icons'
import { translate } from 'twake-i18n'

import styles from '@/styles/dropzone.styl'

const DropzoneTeaser = translate()(({ t, currentFolder }) => (
  <div className={styles['fil-dropzone-teaser']}>
    <div className={styles['fil-dropzone-teaser-icon']}>
      <Icon icon={Upload} size={24} color="var(--primaryContrastTextColor)" />
    </div>
    <div className={styles['fil-dropzone-teaser-content']}>
      <p>{t('Files.dropzone.teaser')}</p>
      <span className={styles['fil-dropzone-teaser-folder']}>
        {(currentFolder && currentFolder.name) || 'Drive'}
      </span>
    </div>
  </div>
))
export default DropzoneTeaser
