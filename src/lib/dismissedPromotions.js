// The promotions of the desktop app remember in localStorage that they were
// dismissed.

const LEGACY_DATABASE = 'localforage'
const LEGACY_STORE = 'keyvaluepairs'

// They used to keep it in the IndexedDB database of localforage
const readLegacyFlag = key =>
  new Promise(resolve => {
    if (typeof indexedDB === 'undefined') return resolve(false)
    try {
      const request = indexedDB.open(LEGACY_DATABASE)
      request.onerror = () => resolve(false)
      // The database does not exist: do not create it
      request.onupgradeneeded = () => request.transaction.abort()
      request.onsuccess = () => {
        const database = request.result
        if (!database.objectStoreNames.contains(LEGACY_STORE)) {
          database.close()
          return resolve(false)
        }
        const read = database
          .transaction(LEGACY_STORE)
          .objectStore(LEGACY_STORE)
          .get(key)
        read.onsuccess = () => resolve(read.result === true)
        read.onerror = () => resolve(false)
        database.close()
      }
    } catch {
      resolve(false)
    }
  })

/**
 * @param {string} key - Key of the promotion
 * @returns {Promise<boolean>} Whether the user dismissed it
 */
export const isPromotionDismissed = async key => {
  try {
    if (localStorage.getItem(key) === 'true') return true
  } catch {
    // Storage disabled by the browser
  }
  return readLegacyFlag(key)
}

/**
 * @param {string} key - Key of the promotion
 */
export const dismissPromotion = key => {
  try {
    localStorage.setItem(key, 'true')
  } catch {
    // Storage disabled by the browser: it will show again
  }
}
