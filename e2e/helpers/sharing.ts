import type { Page, Response, Route } from '@playwright/test'

import {
  ADMIN_PASSPHRASE,
  ADMIN_USER,
  ORG_DOMAIN,
  USERS,
  User,
  getAdminUrl,
  stackExec
} from './config'
import { escapeRegExp, expect } from './fixtures'
import { t } from './i18n'
import { DrivePage } from '../pages/DrivePage'
import { InvitationBannerPage } from '../pages/InvitationBannerPage'
import { ShareByLinkPage } from '../pages/ShareByLinkPage'
import { ShareModalPage } from '../pages/ShareModalPage'

/**
 * Cross-instance sharing flows shared by the shared-drive specs. With the
 * federated flags on, sharing a folder through the modal creates a shared
 * drive on the stack, so "share a folder" and "create a shared drive" are
 * the same UI gesture.
 */

interface ShareFolderOptions {
  /** Role granted to Bob. The modal defaults to Editor. */
  role?: 'Viewer' | 'Editor'
  /** Runs inside the folder before it is shared — seed content here so the
   * drive starts non-empty. */
  seed?: () => Promise<void>
  /** Folder the new one goes in. Alice's root by default. */
  parentId?: string
}

/** Alice creates a folder at her root or in `parentId`, optionally seeds it,
 * and shares it with Bob from inside the folder via the toolbar Share button. */
export async function createAndShareFolderWithBob(
  alicePage: Page,
  aliceDrive: DrivePage,
  folderName: string,
  opts: ShareFolderOptions = {}
): Promise<void> {
  const parentPath = opts.parentId ? `/${opts.parentId}` : ''
  await alicePage.goto(`${USERS.alice.appUrl}/#/folder${parentPath}`)
  await aliceDrive.createFolder(folderName)
  await aliceDrive.openFolder(folderName)

  await opts.seed?.()

  const modal = await aliceDrive.openShareModal()
  if (opts.role) await modal.setNewMemberRole(opts.role)
  await modal.addMember(USERS.bob.email)
  await modal.share()
}

/** The Sharings list is split into tab routes: rows shared
 * WITH the user live on `with-me` (the default), the user's own shares on
 * `by-me`, organizational drives on `drives`. */
export type SharingsTab = 'with-me' | 'by-me' | 'drives'

/** Sharing propagates asynchronously across instances — reload the user's
 * Sharings tab until the row shows up. Recipients find their rows on the
 * default `with-me` tab; pass `by-me` when asserting the OWNER's side. */
export async function waitForSharingRow(
  page: Page,
  user: User,
  drive: DrivePage,
  name: string,
  tab: SharingsTab = 'with-me'
): Promise<void> {
  await expect(async () => {
    await page.goto(`${user.appUrl}/#/sharings/${tab}`)
    await drive.row(name).waitVisible({ timeout: 5_000 })
  }).toPass({ timeout: 30_000 })
}

/**
 * Open a shared drive as the RECIPIENT, from their Sharings tab. The
 * recipient has no local copy, so the drive opens on the proxied
 * /shareddrive/:driveId/:folderId route.
 */
export async function openSharedDrive(
  page: Page,
  user: User,
  drive: DrivePage,
  name: string
): Promise<void> {
  await waitForSharingRow(page, user, drive, name)
  const sharingRow = drive.row(name)
  const isNewSharingShortcut = await sharingRow.isNewSharingShortcut()
  const sharingsLink = page.getByRole('complementary').getByRole('link', {
    name: new RegExp(escapeRegExp(t('Nav.item_sharings')))
  })
  const sharingsLinkText = isNewSharingShortcut
    ? await sharingsLink.textContent()
    : null

  // Opening the drive starts a foreground realtime connection. The stack
  // uses it to mark the shortcut as seen, so wait until Drive receives that
  // update before a beforeAll hook can close this temporary browser context.
  const folderLoaded = waitForDriveFolderContent(page)
  await sharingRow.open()
  await page.waitForURL(/\/shareddrive\/[^/]+\/[^/]+/)
  await folderLoaded
  if (sharingsLinkText !== null) {
    await expect
      .poll(() => sharingsLink.textContent(), { timeout: 30_000 })
      .not.toBe(sharingsLinkText)
  }
}

/** The proxied folder-content fetch of a shared drive. Waiting for it —
 * not just for the URL change — is what guarantees the displayed folder
 * has actually switched. */
function waitForDriveFolderContent(page: Page): Promise<Response> {
  return page.waitForResponse(response => {
    const url = new URL(response.url())

    return (
      response.request().method() === 'GET' &&
      /\/sharings\/drives\/[^/]+\/[^/]+$/.test(url.pathname) &&
      url.searchParams.has('page[limit]') &&
      response.ok()
    )
  })
}

/** Holds the sharings of the files, as on a slow network, until the returned
 * function releases them: the views render before Drive knows the sharings. */
export async function holdFileSharings(
  page: Page
): Promise<() => Promise<void>> {
  const url = /\/sharings\/doctype\/io\.cozy\.files/
  let release = (): void => undefined
  const released = new Promise<void>(resolve => {
    release = resolve
  })
  const held: Promise<void>[] = []
  const hold = (route: Route): Promise<void> => {
    // The request of a page reloaded since then is already gone
    const continued = released.then(() => route.continue().catch(() => {}))
    held.push(continued)
    return continued
  }
  await page.route(url, hold)
  return async () => {
    release()
    await Promise.all(held)
    await page.unroute(url, hold)
  }
}

/** Open a folder from inside the currently displayed shared drive. The
 * double-click only starts the navigation: the URL can point at the target
 * while the displayed folder still holds the parent's contents, so a write
 * issued too early would land in the parent. */
export async function openFolderInDrive(
  page: Page,
  drive: DrivePage,
  name: string
): Promise<void> {
  const folderLoaded = waitForDriveFolderContent(page)
  await drive.row(name).open()
  await folderLoaded
}

/** Record every realtime frame received on the page's WebSocket
 * connections from now on. Returns the live array: inspect it once the
 * update whose presence or absence is expected has been observed in the
 * UI. A connection that was already open cannot be observed — reload the
 * page after attaching so the realtime socket opens under the capture. With
 * `url`, only the sockets whose URL matches it are recorded. */
export function captureRealtimeFrames(page: Page, url?: RegExp): string[] {
  const frames: string[] = []
  page.on('websocket', socket => {
    if (url && !url.test(socket.url())) return
    socket.on('framereceived', message => frames.push(String(message.payload)))
  })
  return frames
}

export interface FileEvent {
  event: string
  id: string
  doc: Record<string, unknown>
}

/** The io.cozy.files events of frames captured by captureRealtimeFrames. */
export function fileEvents(frames: string[]): FileEvent[] {
  return frames.flatMap(frame => {
    const { event, payload } = JSON.parse(frame) as {
      event: string
      payload?: { type?: string; id: string; doc?: Record<string, unknown> }
    }
    if (payload?.type !== 'io.cozy.files') return []
    return [{ event, id: payload.id, doc: payload.doc ?? {} }]
  })
}

/**
 * Open the same folder as its OWNER, from My Drive. The owner shares their
 * own folder, so the live content sits in their storage and renders on the
 * regular /folder route — there is no proxied /shareddrive view on the
 * owner's side. Use this to assert what the owner sees after a recipient
 * writes into the drive.
 */
export async function openOwnerFolder(
  page: Page,
  user: User,
  drive: DrivePage,
  name: string
): Promise<void> {
  await page.goto(`${user.appUrl}/#/folder`)
  await drive.row(name).open()
  await page.waitForURL(/\/folder\/[^/]+$/)
}

/**
 * Create the public link of the folder on display and let its visitors edit,
 * then close the share modal. Returns the URL of the link.
 */
export async function createEditableLink(
  page: Page,
  drive: DrivePage,
  fileName?: string
): Promise<string> {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  const openShare = () =>
    fileName ? drive.row(fileName).share() : drive.openShareModal()
  await openShare()
  const link = new ShareByLinkPage(page)
  const url = await link.createLink()
  // The role of the link only shows once the modal reads it again
  await new ShareModalPage(page).dismiss()
  await openShare()
  await link.waitForLinkRow()
  await link.allowEditing()
  await new ShareModalPage(page).dismiss()
  return url
}

const ADMIN_AUTH = `Basic ${Buffer.from(`${ADMIN_USER}:${ADMIN_PASSPHRASE}`).toString('base64')}`

// An organization of its own, apart from the users' one: the stack would
// otherwise read the contacts of its instance first for every user. Instance
// names allow letters and digits only.
const DRIVES_ORG_ID = 'e2eorgdrives'

/** The instance named after the organization: the stack makes the drives it
 * creates organization drives. */
export async function ensureOrgInstance(member: User): Promise<string> {
  const instance = member.instance.replace(/^[^.]+/, DRIVES_ORG_ID)
  const existing = await fetch(`${getAdminUrl()}/instances/${instance}`, {
    headers: { Authorization: ADMIN_AUTH, Accept: 'application/json' }
  })
  if (existing.ok) return instance
  const params = new URLSearchParams({
    Domain: instance,
    Email: `${DRIVES_ORG_ID}@${ORG_DOMAIN}`,
    Locale: 'en',
    ContextName: 'default',
    OrgID: DRIVES_ORG_ID,
    OrgDomain: ORG_DOMAIN
  })
  const res = await fetch(`${getAdminUrl()}/instances?${params}`, {
    method: 'POST',
    headers: { Authorization: ADMIN_AUTH, Accept: 'application/json' }
  })
  // Another worker may have created it in the meantime
  if (!res.ok && res.status !== 409) {
    throw new Error(
      `Create organization instance ${instance} failed (${res.status}): ${await res.text()}`
    )
  }
  return instance
}

function makeSharingsToken(instance: string): string {
  return stackExec(
    'instances',
    'token-cli',
    instance,
    'io.cozy.files io.cozy.sharings io.cozy.contacts'
  )
}

/** Creates an organization drive named `name` on `orgInstance`, with `member`,
 * who still has to accept the invitation. The stack makes the folder and the
 * sharing first: trash the folder by its name if this fails. */
export async function createOrgDrive({
  orgInstance,
  member,
  name,
  readOnly = false
}: {
  orgInstance: string
  member: User
  name: string
  readOnly?: boolean
}): Promise<void> {
  const token = makeSharingsToken(orgInstance)
  const headers = {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/vnd.api+json',
    Accept: 'application/vnd.api+json'
  }
  const contactId = `e2e-org-contact-${member.instance.split('.')[0]}`
  const contact = await fetch(
    `http://${orgInstance}/data/io.cozy.contacts/${contactId}`,
    {
      method: 'PUT',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullname: member.label,
        email: [{ address: member.email, primary: true }],
        cozy: [{ url: `http://${member.instance}`, primary: true }]
      })
    }
  )
  // A prior persistent run has already created this contact.
  if (!contact.ok && contact.status !== 409) {
    throw new Error(
      `Create organization contact failed (${contact.status}): ${await contact.text()}`
    )
  }
  const drive = await fetch(`http://${orgInstance}/sharings/drives`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      data: {
        type: 'io.cozy.sharings',
        attributes: { name, description: name },
        relationships: {
          [readOnly ? 'read_only_recipients' : 'recipients']: {
            data: [{ id: contactId, type: 'io.cozy.contacts' }]
          }
        }
      }
    })
  })
  if (!drive.ok) {
    throw new Error(
      `Create organization drive failed (${drive.status}): ${await drive.text()}`
    )
  }
}

/** Accepts the invitation to the organization drive named `name`. */
export async function acceptOrgDrive(
  page: Page,
  member: User,
  drive: DrivePage,
  name: string
): Promise<void> {
  // Banners left by other specs on this worker are older: close them first
  const invitation = new InvitationBannerPage(page)
  await expect(async () => {
    await page.goto(`${member.appUrl}/#/folder`)
    let shown = await invitation.sharedName()
    while (shown !== '' && shown !== name) {
      await invitation.close()
      shown = await invitation.sharedName()
    }
    expect(shown).toBe(name)
  }).toPass({ timeout: 60_000 })
  await invitation.accept()
  await waitForSharingRow(page, member, drive, name, 'drives')
}

/** Creates a shared drive named `name` that the user of `instance` owns, with
 * no member yet. */
export async function createOwnedDrive(
  instance: string,
  name: string
): Promise<void> {
  const res = await fetch(`http://${instance}/sharings/drives`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${makeSharingsToken(instance)}`,
      'Content-Type': 'application/vnd.api+json',
      Accept: 'application/vnd.api+json'
    },
    body: JSON.stringify({
      data: {
        type: 'io.cozy.sharings',
        attributes: { name, description: name }
      }
    })
  })
  if (!res.ok) {
    throw new Error(
      `Create shared drive failed (${res.status}): ${await res.text()}`
    )
  }
}
