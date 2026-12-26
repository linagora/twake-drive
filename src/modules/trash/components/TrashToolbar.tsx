import cx from 'classnames'
import React, { FC } from 'react'
import { useNavigate } from 'react-router-dom'

import { Icon, Trash } from '@linagora/twake-icons'
import { BarRight } from 'cozy-bar'
import { makeActions } from 'cozy-ui/transpiled/react/ActionsMenu/Actions'
import Button from 'cozy-ui/transpiled/react/Buttons'
import useBreakpoints from 'cozy-ui/transpiled/react/providers/Breakpoints'
import { useI18n } from 'twake-i18n'

import { MoreMenu } from '@/components/MoreMenu'
import { selectable } from '@/modules/actions/components/selectable'
import SearchButton from '@/modules/drive/Toolbar/components/SearchButton'
import ViewSwitcher from '@/modules/drive/Toolbar/components/ViewSwitcher'
import { useSelectionContext } from '@/modules/selection/SelectionProvider'
import { emptyTrash } from '@/modules/trash/components/actions/emptyTrash'

interface TrashToolbarProps {
  isTrashEmpty?: boolean
}

const TrashToolbar: FC<TrashToolbarProps> = ({ isTrashEmpty = false }) => {
  const { t } = useI18n()
  const { isMobile } = useBreakpoints()
  const navigate = useNavigate()

  const { showSelectionBar, isSelectionBarVisible } = useSelectionContext()

  const handleEmptyTrash = (): void => {
    navigate('empty')
  }

  const availableActions = isTrashEmpty
    ? [selectable]
    : [selectable, emptyTrash]

  const actions = makeActions(availableActions, {
    t,
    showSelectionBar,
    navigate
  })

  if (isMobile) {
    return (
      <BarRight>
        <SearchButton />
        <MoreMenu actions={actions} docs={[]} />
      </BarRight>
    )
  }

  return (
    <div
      className={cx('u-flex', 'u-flex-items-center', 'u-ml-auto')}
      role="toolbar"
    >
      <ViewSwitcher className="u-mr-half" />
      <Button
        variant="secondary"
        color="error"
        onClick={handleEmptyTrash}
        disabled={isSelectionBarVisible || isTrashEmpty}
        startIcon={<Icon icon={Trash} />}
        label={t('TrashToolbar.emptyTrash')}
      />
    </div>
  )
}

export { TrashToolbar }
