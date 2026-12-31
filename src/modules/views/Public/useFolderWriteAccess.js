import usePublicWritePermissions from './usePublicWritePermissions'

export const useFolderWriteAccess = fetchStatus => {
  const { hasWritePermissions } = usePublicWritePermissions()

  return fetchStatus !== 'failed' && hasWritePermissions
}
