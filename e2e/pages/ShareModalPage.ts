import type { Page, Locator } from '@playwright/test'

import { escapeRegExp, expect } from '../helpers/fixtures'
import { t } from '../helpers/i18n'

type Role = 'Viewer' | 'Editor'

/** The label the app renders for a role. */
const roleLabel = (role: Role): string =>
  t(
    role === 'Editor'
      ? 'cozy-sharing:Share.type.two-way'
      : 'cozy-sharing:Share.type.one-way'
  )

const anyRoleLabel = (): string =>
  `${escapeRegExp(roleLabel('Viewer'))}|${escapeRegExp(roleLabel('Editor'))}`

export class ShareModalPage {
  private readonly page: Page
  /** The modal dialog — exposed so tests can assert its inner elements. */
  readonly dialog: Locator

  /** `dialog` narrows the modal down when another dialog stays open around
   * it, such as the editor of OnlyOffice. */
  constructor(page: Page, dialog: Locator = page.getByRole('dialog')) {
    this.page = page
    this.dialog = dialog
  }

  /** Tags the outer node of the dialog: it stays when the dialog is kept and
   * only changes layout, and goes when the dialog is mounted again. */
  async markDialog(marker: string): Promise<void> {
    await this.page
      .locator('.MuiDialog-root')
      .filter({ has: this.dialog })
      .evaluate((root, value) => {
        root.dataset.e2eDialogMarker = value
      }, marker)
  }

  markedDialog(marker: string): Locator {
    return this.page.locator(
      `.MuiDialog-root[data-e2e-dialog-marker="${marker.replace(/["\\]/g, '\\$&')}"]`
    )
  }

  /** Send button of the invite field. */
  get shareButton(): Locator {
    return this.dialog.getByRole('button', {
      name: new RegExp(
        `^${escapeRegExp(t('cozy-sharing:MemberAutocomplete.send'))}$`,
        'i'
      )
    })
  }

  get onlyByLinkNotice(): Locator {
    return this.dialog.getByText(
      new RegExp(
        escapeRegExp(
          t('cozy-sharing:Files.share.shareByEmail.onlyByLink', {
            type: t('cozy-sharing:Files.share.shareByEmail.type.folder')
          })
        ),
        'i'
      )
    )
  }

  get hasSharedChildNotice(): Locator {
    return this.dialog.getByText(
      new RegExp(
        escapeRegExp(t('cozy-sharing:Files.share.shareByEmail.hasSharedChild')),
        'i'
      )
    )
  }

  get whoHasAccess(): Locator {
    return this.dialog.getByText(
      new RegExp(
        escapeRegExp(t('cozy-sharing:Share.contacts.whoHasAccess')),
        'i'
      )
    )
  }

  /** Shown instead of the member list once nobody but the owner is left. */
  get noMemberNotice(): Locator {
    return this.dialog.getByText(
      t('cozy-ui-member-list:MemberList.empty.title')
    )
  }

  get copyLinkButton(): Locator {
    return this.dialog.getByRole('button', {
      name: new RegExp(
        `^${escapeRegExp(t('cozy-sharing:Files.share.shareByLink.copy'))}$`,
        'i'
      )
    })
  }

  get hasSharedParentNotice(): Locator {
    return this.dialog.getByText(
      new RegExp(
        escapeRegExp(
          t('cozy-sharing:Files.share.shareByEmail.hasSharedParent')
        ),
        'i'
      )
    )
  }

  get contactInput(): Locator {
    return this.dialog.getByRole('textbox').first()
  }

  get contactCombobox(): Locator {
    return this.dialog.getByRole('combobox')
  }

  get firstListItem(): Locator {
    return this.dialog.getByRole('listitem').first()
  }

  async waitForOpen(): Promise<void> {
    await this.dialog.waitFor({ state: 'visible' })
  }

  /** Validates the typed email: the field turns it into the matching contact
   * when one is suggested, whose suggestion may show its instance rather than
   * its email, so the suggestion itself is not clicked. */
  async addMember(email: string): Promise<void> {
    await this.contactInput.fill(email)
    await this.contactInput.press('Enter')
    await expect(this.contactInput).toHaveValue('')
  }

  /** Pick the role granted to the members being added. The selector is the
   * dropdown button sitting inside the recipient combobox (next to the
   * contact input) — the per-member role buttons in the list below are
   * outside the combobox, so they can't be confused with it. The role menu
   * itself is portal'd outside the dialog. */
  async setNewMemberRole(role: 'Viewer' | 'Editor'): Promise<void> {
    await this.dialog
      .getByRole('combobox')
      .getByRole('button', { name: new RegExp(`^(${anyRoleLabel()})$`, 'i') })
      .click()
    const menu = this.page.getByRole('menu')
    await menu
      .getByRole('menuitem', {
        name: new RegExp(`^${escapeRegExp(roleLabel(role))}$`, 'i')
      })
      .click()
    await menu.waitFor({ state: 'hidden' })
  }

  /** Opens the role menu for an already-added member and picks `role`,
   * without handling any confirm dialog that might follow. Use this instead
   * of setMemberRole when the test needs to interact with
   * DowngradePermissionConfirmDialog itself (DowngradeConfirmDialogPage). */
  async selectMemberRole(
    nameOrEmail: string,
    role: 'Viewer' | 'Editor'
  ): Promise<void> {
    await this.memberRole(nameOrEmail).click()
    const menu = this.page.getByRole('menu')
    await menu
      .getByRole('menuitem', {
        name: new RegExp(`^${escapeRegExp(roleLabel(role))}$`, 'i')
      })
      .click()
    await menu.waitFor({ state: 'hidden' })
  }

  /** Same as selectMemberRole, but also confirms the second, stacked confirm
   * dialog (DowngradePermissionConfirmDialog) interposed when downgrading a
   * member on a folder that has a shared parent — only if it shows up
   * within a short grace window, same pattern as removeMember. */
  async setMemberRole(
    nameOrEmail: string,
    role: 'Viewer' | 'Editor'
  ): Promise<void> {
    await this.selectMemberRole(nameOrEmail, role)

    const confirmButton = this.page
      .getByRole('dialog')
      .filter({
        has: this.page.getByRole('button', {
          name: t('cozy-sharing:DowngradePermissionConfirmDialog.confirm')
        })
      })
      .last()
      .getByRole('button', {
        name: t('cozy-sharing:DowngradePermissionConfirmDialog.confirm')
      })
    const appeared = await confirmButton
      .waitFor({ state: 'visible', timeout: 2_000 })
      .then(() => true)
      .catch((err: Error) => {
        if (err.name === 'TimeoutError') return false
        throw err
      })
    if (appeared) await confirmButton.click()
  }

  /** Row of an already-added member in the dialog's member list. Matches on
   * any text in the row (display name, email or instance URL). */
  memberItem(nameOrEmail: string): Locator {
    return this.dialog.getByRole('listitem').filter({ hasText: nameOrEmail })
  }

  /** Role dropdown button ("Editor"/"Viewer") of a confirmed member row.
   * Only rendered for confirmed members, never for pending ones or the owner. */
  memberRole(nameOrEmail: string): Locator {
    return this.memberItem(nameOrEmail)
      .getByRole('button')
      .filter({ hasText: new RegExp(`^(${anyRoleLabel()})$`, 'i') })
  }

  /** Remove/revoke button of a member row. */
  memberRemoveButton(nameOrEmail: string): Locator {
    return this.memberItem(nameOrEmail).getByRole('button', {
      name: new RegExp(
        escapeRegExp(t('cozy-ui-member-row:MemberRow.remove')),
        'i'
      )
    })
  }

  /** Revoke a member's access from the member list. Some cozy-sharing
   * versions interpose a confirm dialog, some don't — confirm only if one
   * shows up within a short grace window. */
  async removeMember(nameOrEmail: string): Promise<void> {
    await this.memberItem(nameOrEmail)
      .getByRole('button', {
        name: new RegExp(
          escapeRegExp(t('cozy-ui-member-row:MemberRow.remove')),
          'i'
        )
      })
      .click()
    // A confirm dialog, if it appears, is a SECOND dialog on top of this
    // share modal. Scope to the dialog that actually carries a revoke button
    // (not this modal) so the match can't hit a control in the share modal,
    // and drop the over-generic "ok".
    const confirmAction = /^(remove|revoke|confirm)$/i
    const confirmButton = this.page
      .getByRole('dialog')
      .filter({ has: this.page.getByRole('button', { name: confirmAction }) })
      .last()
      .getByRole('button', { name: confirmAction })
    const appeared = await confirmButton
      .waitFor({ state: 'visible', timeout: 2_000 })
      .then(() => true)
      .catch((err: Error) => {
        if (err.name === 'TimeoutError') return false
        throw err
      })
    if (appeared) await confirmButton.click()
    await this.memberItem(nameOrEmail).waitFor({
      state: 'hidden',
      timeout: 10_000
    })
  }

  /** Sends the invitations from the field, then closes the modal, which
   * stays open after sending. The field hides its placeholder while members
   * are picked and shows it again once the invitations are sent. The name is
   * anchored so it can't also match "Copy link" or "Send link". */
  async share(): Promise<void> {
    await this.shareButton.click()
    await expect(this.contactInput).toHaveAttribute('placeholder', /.+/, {
      timeout: 15_000
    })
    await this.close()
  }

  /** Closes through the "Done" or "Close" button, whichever the modal shows. */
  async dismiss(): Promise<void> {
    await this.dialog
      .getByRole('button', { name: /^(done|close)$/i })
      .first()
      .click()
    await this.dialog.waitFor({ state: 'hidden' })
  }

  async close(): Promise<void> {
    await this.dialog.getByRole('button', { name: /close/i }).click()
    await this.dialog.waitFor({ state: 'hidden', timeout: 10_000 })
  }
}
