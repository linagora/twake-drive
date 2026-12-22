import React, { Component } from 'react'

import { Icon, Cross } from '@linagora/twake-icons'
import { withClient } from 'cozy-client'

import styles from './styles.styl'

import {
  getDesktopAppDownloadLink,
  isClientAlreadyInstalled,
  NOVIEWER_DESKTOP_CTA
} from '@/components/pushClient'
import {
  isPromotionClosed,
  savePromotionClosed
} from '@/components/pushClient/closedPromotions'
import Config from '@/config/config.json'

class CallToAction extends Component {
  state = {
    mustShow: false
  }

  async componentDidMount() {
    if (Config.promoteApp.isActivated !== true) return
    const seen = isPromotionClosed(NOVIEWER_DESKTOP_CTA)
    if (!seen) {
      try {
        const mustSee = !(await isClientAlreadyInstalled(this.props.client))
        if (mustSee) {
          this.setState({ mustShow: true })
        }
      } catch (_e) {
        this.setState({ mustShow: false })
      }
    }
  }

  markAsSeen = () => {
    this.setState({ mustShow: false })
    savePromotionClosed(NOVIEWER_DESKTOP_CTA)
  }

  render() {
    if (!this.state.mustShow || Config.promoteApp.isActivated !== true)
      return null

    const { t } = this.props

    const link = getDesktopAppDownloadLink({ t })

    return (
      <div className={styles['pho-viewer-noviewer-cta']}>
        <Icon
          className={styles['pho-viewer-noviewer-cta-cross']}
          color="var(--white)"
          icon={Cross}
          onClick={this.markAsSeen}
        />
        <h3>{t('Viewer.noviewer.cta.saveTime')}</h3>
        <ul>
          <li>
            <a target="_blank" href={link} rel="noreferrer">
              {t('Viewer.noviewer.cta.installDesktop')}
            </a>
          </li>
          <li>{t('Viewer.noviewer.cta.accessFiles')}</li>
        </ul>
      </div>
    )
  }
}
export default withClient(CallToAction)
