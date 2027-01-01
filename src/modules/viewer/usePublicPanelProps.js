import usePublicWritePermissions from '@/modules/views/Public/usePublicWritePermissions'

/**
 * Panel settings of the viewer for a public link: the document type and summary
 * blocks are kept only when the visitor has something to read or can write.
 */
export const usePublicPanelProps = file => {
  const { hasWritePermissions } = usePublicWritePermissions()

  return {
    qualifications: {
      disabled: !hasWritePermissions && !file?.metadata?.qualification
    },
    summary: {
      disabled: !hasWritePermissions && !file?.metadata?.description
    }
  }
}
