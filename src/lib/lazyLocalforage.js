// The promotions of the desktop app remember in localforage whether they were
// seen. It is only read once the app has rendered: keep it out of the main
// bundle.
const loadLocalforage = async () => (await import('localforage')).default

const lazyLocalforage = {
  getItem: async key => (await loadLocalforage()).getItem(key),
  setItem: async (key, value) => (await loadLocalforage()).setItem(key, value)
}

export default lazyLocalforage
