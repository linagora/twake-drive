/* eslint-disable import/order */
// The page of MOVE io.cozy.files (the move dialog): its code comes with the page.
import '@/targets/intents/styles'

import SharingProvider from 'cozy-sharing'

import { MoveIntent } from '@/modules/services/components/MoveIntent'
import { provideServiceComponent } from '@/modules/services/components/serviceComponents'
import { bootIntentPage } from '@/targets/intents/boot'

provideServiceComponent('MOVE', MoveIntent)

bootIntentPage({ sharingProvider: SharingProvider })
