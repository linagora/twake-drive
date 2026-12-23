// The browser may throw on any access to localStorage: the promotions then
// stay hidden, as closing them could not be remembered
export const isPromotionClosed = key => {
  try {
    return localStorage.getItem(key) !== null
  } catch {
    return true
  }
}

export const savePromotionClosed = key => {
  try {
    localStorage.setItem(key, 'true')
  } catch {
    // Then not kept for the next load
  }
}
