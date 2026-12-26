const getQueryParameter = () =>
  Object.fromEntries(
    new URLSearchParams(
      window.location.search
        .substring(1)
        .split('&')
        // URLSearchParams reads a parameter without "=" as an empty string
        .map(pair => (pair && !pair.includes('=') ? `${pair}=true` : pair))
        .join('&')
    )
  )

export default getQueryParameter
