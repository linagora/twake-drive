import PropTypes from 'prop-types'
import React, { Suspense, lazy, useMemo, useRef, useState } from 'react'

import { useClient } from 'cozy-client'
import { SharingContext } from 'cozy-sharing'

// cozy-sharing's SharingProvider (its state and actions) in a chunk of its
// own, mounted beside the children, not around them: they render at once,
// with the value SharingProvider gives before its sharings are loaded, then
// with its own value. The children are not mounted again.
const SharingValueSource = lazy(
  () =>
    import(/* webpackChunkName: "sharing-provider" */ './SharingValueSource')
)

// What SharingProvider's selectors give on its initial, empty, state.
const EMPTY_STATE_SELECTORS = {
  isOwner: () => true,
  isSharedDrive: () => false,
  isOrgSharedDrive: () => false,
  canLeave: () => true,
  canReshare: () => false,
  getOwner: () => undefined,
  getSharingType: () => false,
  getSharingById: () => undefined,
  getSharingForSelf: () => null,
  getRecipients: () => [],
  getSharedParentPath: () => null,
  getDocumentPermissions: () => [],
  getSharingLink: () => null,
  getFederatedShareLink: () => null,
  hasSharedParent: () => false,
  hasSharedChild: () => false,
  getEffectiveRecipients: () => [],
  hasLoadedEffectiveRecipients: () => false,
  hasWriteAccess: (docId, driveId) => !driveId,
  // Nothing to invalidate yet
  invalidateEffectiveRecipients: () => {}
}

// Its actions: they wait for it, then run.
const ACTIONS = [
  'share',
  'revoke',
  'revokeGroup',
  'revokeSelf',
  'shareByLink',
  'ensureSharingLink',
  'fetchSharedDriveSharingLinks',
  'updateDocumentPermissions',
  'revokeSharingLink',
  'revokeAllRecipients',
  'refresh',
  'renameSharedDrive',
  'updateSharingMemberType',
  'fetchEffectiveRecipients'
]

const makeInitialValue = (client, documentType, onShared, loaded) => ({
  byDocId: {},
  sharings: [],
  permissions: [],
  sharedFolderPaths: [],
  documentType,
  instanceUri: client.getStackClient().uri,
  subDomainType: client.getInstanceOptions().subdomain,
  onShared: onShared || (() => {}),
  hasLoadedAtLeastOnePage: false,
  allLoaded: false,
  contactsSuggestEnabled: undefined,
  ...EMPTY_STATE_SELECTORS,
  ...Object.fromEntries(
    ACTIONS.map(name => [
      name,
      (...args) => loaded.then(value => value[name](...args))
    ])
  )
})

const DeferredSharingProvider = ({
  doctype,
  documentType = 'Document',
  onShared,
  children
}) => {
  const client = useClient()
  const loaded = useRef(null)
  if (!loaded.current) {
    let resolveLoaded
    const promise = new Promise(resolve => {
      resolveLoaded = resolve
    })
    loaded.current = { promise, resolve: resolveLoaded }
  }
  const initialValue = useMemo(
    () =>
      makeInitialValue(client, documentType, onShared, loaded.current.promise),
    [client, documentType, onShared]
  )
  const [value, setValue] = useState(null)
  const publish = useMemo(
    () => nextValue => {
      loaded.current.resolve(nextValue)
      setValue(nextValue)
    },
    []
  )

  return (
    <>
      <Suspense fallback={null}>
        <SharingValueSource
          doctype={doctype}
          documentType={documentType}
          onShared={onShared}
          onValue={publish}
        />
      </Suspense>
      <SharingContext.Provider value={value ?? initialValue}>
        {children}
      </SharingContext.Provider>
    </>
  )
}

DeferredSharingProvider.propTypes = {
  doctype: PropTypes.string.isRequired,
  documentType: PropTypes.string,
  onShared: PropTypes.func,
  children: PropTypes.node
}

export default DeferredSharingProvider
