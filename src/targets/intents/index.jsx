/* eslint-disable import/order */
// The page of every intent: the code of its service is loaded once the
// intent is known. Drive's own intents have a page each (src/targets/intent-*).
import './styles'

import { bootIntentPage } from './boot'

import SharingProvider from 'cozy-sharing'

bootIntentPage({ sharingProvider: SharingProvider })
