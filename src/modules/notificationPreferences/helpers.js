import { NOTIFICATION_PREFERENCES_ID } from '@/constants/config'
import logger from '@/lib/logger'
import { buildNotificationPreferencesQuery } from '@/queries'

/**
 * @param {object} mail - Frequency and events of the notification preferences
 * @param {object} changes - The frequency or the events that change
 * @returns {object} The whole frequency and events, once changed
 */
export const applyMailChanges = (mail, changes) => ({
  ...mail,
  ...changes,
  events: { ...mail.events, ...changes.events }
})

/**
 * Loads the notification preferences in the store. A failure is logged, and
 * can be read in the state of the query.
 *
 * @param {import('cozy-client').default} client
 * @returns {Promise<void>}
 */
export const fetchPreferences = async client => {
  const { definition, options } = buildNotificationPreferencesQuery()
  try {
    await client.query(definition(), options)
  } catch (error) {
    logger.warn('Loading the notification preferences failed', error)
  }
}

const saveMailChangesAfter = async ({ previousSave, client, changes }) => {
  await previousSave
  try {
    const preferences = client.getDocumentFromState(
      'io.cozy.settings',
      NOTIFICATION_PREFERENCES_ID
    )
    await client.save(
      { ...preferences, mail: applyMailChanges(preferences.mail, changes) },
      { forceLink: 'stack' }
    )
    return true
  } catch (error) {
    logger.error('Saving the notification preferences failed', error)
    await fetchPreferences(client)
    return false
  }
}

let lastSave = Promise.resolve(true)

/**
 * Saves a change on top of the last saved preferences, once the previous save
 * is over, as the stack refuses a write on a stale revision. After a failure,
 * the store holds the preferences of the stack again.
 *
 * @param {import('cozy-client').default} client
 * @param {object} changes - The frequency or the events that change
 * @returns {Promise<boolean>} Whether the change is saved
 */
export const saveMailChanges = (client, changes) => {
  lastSave = saveMailChangesAfter({ previousSave: lastSave, client, changes })
  return lastSave
}
