/* eslint-disable import/order */
// The page of PICK io.cozy.files (the file picker): its code comes with the page.
import '@/targets/intents/styles'

import DeferredSharingProvider from '@/lib/DeferredSharingProvider'
import Picker from '@/modules/services/components/Picker'
import { provideServiceComponent } from '@/modules/services/components/serviceComponents'
import { bootIntentPage } from '@/targets/intents/boot'

provideServiceComponent('PICK', Picker)

// The picker's first render needs no sharing: its list does not wait for them
bootIntentPage({ sharingProvider: DeferredSharingProvider })
