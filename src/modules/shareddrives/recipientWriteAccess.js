const matchesInstance = (instance, uri) => {
  try {
    return new URL(instance).host === new URL(uri).host
  } catch {
    return false
  }
}

// A merged recipient can combine a ready read-only membership with an
// unaccepted write invitation. Verify the same member of the same source.
const hasWritableSource = ({ recipient, sharing, uri }) =>
  recipient.sources?.some(source => {
    if (source.read_only !== false) return false
    const scope = sharing.getSharingById(source.sharing_id)?.attributes
    const member = scope?.members?.[source.member_index]
    return (
      scope?.active === true &&
      !scope.owner &&
      member?.status === 'ready' &&
      !member.read_only &&
      matchesInstance(member.instance, uri)
    )
  })

export function hasWritableRecipient({
  recipients,
  fileId,
  driveId,
  sharing,
  getInstanceUri
}) {
  return Boolean(
    recipients?.some(
      recipient =>
        recipient.drive_id === driveId &&
        recipient.file_id === fileId &&
        hasWritableSource({
          recipient,
          sharing,
          uri: getInstanceUri()
        })
    )
  )
}
