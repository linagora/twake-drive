declare module 'cozy-ui/*'

declare module 'cozy-ui/transpiled/react/styles' {
  interface CozyStylesTheme {
    breakpoints: {
      down: (key: string) => string
    }
    spacing: (...values: number[]) => string | number
  }

  export function makeStyles<ClassKey extends string>(
    styles:
      | Record<ClassKey, unknown>
      | ((theme: CozyStylesTheme) => Record<ClassKey, unknown>)
  ): () => Record<ClassKey, string>
}

declare module 'cozy-ui/transpiled/react' {
  export const logger: {
    info: (message: string, ...rest: unknown[]) => void
  }

  export const BreakpointsProvider: React.ComponentType
  export const MuiCozyTheme: React.ComponentType
}

declare module 'twake-i18n' {
  export const useI18n: () => {
    t: (key: string, options?: Record<string, unknown>) => string
    f: (date: Date | number, format: string) => string
    lang: string
  }
}

declare module 'cozy-ui/transpiled/react/providers/Alert' {
  export interface showAlertProps {
    message: string
    severity?:
      'primary' | 'secondary' | 'success' | 'error' | 'warning' | 'info'
    action?: React.ReactNode
    duration?: number | null
    noClickAway?: boolean
  }

  export type showAlertFunction = (props: showAlertProps) => void

  export const useAlert: () => {
    showAlert: showAlertFunction
  }
}

declare module 'cozy-ui/transpiled/react/providers/Breakpoints' {
  const useBreakpoints: () => {
    isMobile: boolean
    isTablet: boolean
    isDesktop: boolean
  }

  export const BreakpointsProvider: React.ComponentType<{
    parentBasedIframe?: boolean
    children?: React.ReactNode
  }>

  export default useBreakpoints
}

declare module 'cozy-client/dist/models/file' {
  export const splitFilename: (file: IOCozyFile) => {
    filename: string
    extension: string
  }
  export const isFile: (file: IOCozyFile) => boolean
  export const isDirectory: (
    file: import('components/FolderPicker/types').File
  ) => boolean
  export const isOnlyOfficeFile: (
    file: import('components/FolderPicker/types').File
  ) => boolean
  export const isShortcut: (
    file: import('components/FolderPicker/types').File
  ) => boolean
  export const isSharingShortcut: (
    file: import('cozy-client/types/types').IOCozyFile
  ) => boolean
  export const isNote: (
    file: import('components/FolderPicker/types').File
  ) => boolean
  export const isDocs: (
    file: import('@/components/FolderPicker/types').File
  ) => boolean
  export const shouldBeOpenedByOnlyOffice: (
    file: import('components/FolderPicker/types').File
  ) => boolean
  export const generateNewFileNameOnConflict: (
    filenameWithoutExtension: string,
    conflictOptions?: { delimiter?: string }
  ) => string
  export const getFullpath: (
    client: import('cozy-client/types/CozyClient').CozyClient,
    dirID: string,
    filename: string,
    driveId?: string | null
  ) => Promise<string>
}

declare module 'cozy-client/dist/models/note' {
  export const fetchURL: (
    client: import('cozy-client/types/CozyClient').CozyClient,
    file: { id: string },
    options?: { pathname?: string; driveId?: string; returnUrl?: string | null }
  ) => Promise<string>
}

declare module 'cozy-client/dist/models/instance' {
  export const buildPremiumLink: (instanceInfo: InstanceInfo) => string
}

declare module 'cozy-ui-plus/dist/Paywall' {
  export const AiAssistantPaywall: React.ComponentType<{
    onClose: () => void
  }>
}

declare module 'cozy-ui-plus/dist/providers/CozyTheme' {
  const CozyTheme: React.ComponentType<{
    ignoreItself?: boolean
    ignoreCozySettings?: boolean
    className?: string
    children?: React.ReactNode
  }>
  export default CozyTheme
}

declare module 'cozy-bar' {
  export const BarRight: React.ComponentType<{ children?: React.ReactNode }>
}

declare module 'cozy-stack-client/dist/NotesSchema' {
  export const getDefaultSchema: () => { nodes: unknown[]; marks: unknown[] }
}

declare module '*.svg' {
  import { FC, SVGProps } from 'react'
  const content: FC<SVGProps<SVGElement>>
  export default content
}

declare module 'cozy-ui/transpiled/react/ActionsMenu/Actions' {
  export interface Action<T = import('cozy-client/types/types').IOCozyFile> {
    name: string
    label?: string
    icon: React.ComponentType | string
    displayInSelectionBar?: boolean
    displayCondition?: (
      docs: import('cozy-client/types/types').IOCozyFile[]
    ) => boolean
    disabled?: (docs: import('cozy-client/types/types').IOCozyFile[]) => boolean
    action?: (
      docs: T[],
      opts: { handleAction: HandleActionCallback }
    ) => Promise<void> | void
    Component: ForwardRefExoticComponent<RefAttributes<React.ComponentType>>
  }

  export function divider(): Action

  export function makeActions(
    arg1: (((props?: T) => Action<never>) | boolean)[],
    T
  ): Record<string, Action>[]
}

declare module 'cozy-sharing' {
  export const useSharingContext: () => {
    allLoaded: boolean
    refresh: () => void
    hasWriteAccess: (id: string, driveId?: string) => boolean
    isOwner: (docId: string) => boolean
    getRecipients: (
      docId: string
    ) => import('cozy-sharing/types').SharingRecipient[]
  } & import('./modules/views/Sharings/getSharingsLastUpdatedAt').SharingsTimestampContext

  export const getRecipientsFromSharing: (
    sharing: unknown,
    docId: string
  ) => import('cozy-sharing/types').SharingRecipient[]

  export const SharedBadge: React.ComponentType<{
    docId?: string
    className?: string
    small?: boolean
    xsmall?: boolean
  }>

  export const SharingOwnerAvatar: React.ComponentType<{
    docId?: string
    size?: string
  }>

  export const MemberAvatar: React.ComponentType<{
    recipient: import('cozy-sharing/types').SharingMemberRecipient
    size?: string
  }>

  export const useNativeFileSharing: () => {
    isNativeFileSharingAvailable: boolean
    shareFilesNative: (
      files: import('cozy-client/types/CozyClient').CozyClient[]
    ) => void
  }

  export const shareNative: (props?: T) => Action
}

declare module 'cozy-ui/transpiled/react/Nav' {
  export const NavIcon: React.ComponentType<{
    className?: string
    icon: string | React.ComponentType
  }>
  export const NavText: React.ComponentType<{
    className?: string
    children?: React.ReactNode
  }>
  export const NavItem: React.ComponentType<
    React.LiHTMLAttributes<HTMLLIElement> & { secondary?: boolean }
  >
  export const NavLink: { className: string; activeClassName: string }
  export const NavDesktopDropdown: React.ComponentType<{
    label: string
    defaultOpen?: boolean
    limit?: number
    children?: React.ReactNode
  }>
}

declare module 'cozy-ui/transpiled/react/Typography' {
  const Typography: React.ComponentType<{
    variant?: string
    color?: string
    noWrap?: boolean
    className?: string
    children?: React.ReactNode
  }>
  export default Typography
}

declare module '*.styl' {
  const content: Record<string, string>
  export default content
}

declare module 'cozy-realtime' {
  export default class CozyRealtime {
    constructor(options: {
      client: import('cozy-client').default
      sharedDriveId?: string
    })
    subscribe: (
      event: string,
      doctype: string,
      callback: () => void | Promise<void>
    ) => void
    unsubscribe: (
      event: string,
      doctype: string,
      callback: () => void | Promise<void>
    ) => void
    on: (event: string, callback: () => void) => void
    removeListener: (event: string, callback: () => void) => void
    stop: () => void
  }
}

declare module 'cozy-viewer/dist/Panel/AI/AIAssistantPanel' {
  const AIAssistantPanel: React.ComponentType<{
    className?: string
  }>
  export default AIAssistantPanel
}

declare module 'cozy-viewer/dist/hoc/withViewerLocales' {
  const withViewerLocales: <P>(
    Component: React.ComponentType<P>
  ) => React.ComponentType<P>
  export { withViewerLocales }
}

declare module 'cozy-viewer/dist/providers/ViewerProvider' {
  export const useViewer: () => {
    isOpenAiAssistant: boolean
  }
}

declare module 'cozy-ui/transpiled/react/Buttons' {
  export interface ButtonsProps extends Omit<
    React.ButtonHTMLAttributes<HTMLButtonElement>,
    'color'
  > {
    variant?: 'primary' | 'secondary' | 'ghost' | 'text'
    color?:
      | 'default'
      | 'inherit'
      | 'primary'
      | 'secondary'
      | 'success'
      | 'error'
      | 'warning'
      | 'info'
    height?: 'default' | 'auto'
    size?: 'small' | 'medium' | 'large'
    label?: React.ReactNode
    busy?: boolean
    startIcon?: React.ReactNode
    endIcon?: React.ReactNode
  }

  const Buttons: React.ForwardRefExoticComponent<
    ButtonsProps & React.RefAttributes<HTMLButtonElement>
  >
  export default Buttons
}

declare module 'cozy-ui/transpiled/react/IconButton' {
  export interface IconButtonProps extends Omit<
    React.ButtonHTMLAttributes<HTMLButtonElement>,
    'color'
  > {
    color?: 'default' | 'inherit' | 'primary' | 'secondary' | 'error'
    size?: 'small' | 'medium' | 'large' | 'xlarge'
  }

  const IconButton: React.ForwardRefExoticComponent<
    IconButtonProps & React.RefAttributes<HTMLButtonElement>
  >
  export default IconButton
}

declare module 'cozy-ui/transpiled/react/ListItem' {
  export interface ListItemProps extends React.HTMLAttributes<HTMLElement> {
    button?: boolean
    disabled?: boolean
    gutters?: 'disabled' | 'double' | 'default'
    size?: 'small' | 'medium' | 'large'
    ellipsis?: boolean
  }

  const ListItem: React.ForwardRefExoticComponent<
    ListItemProps & React.RefAttributes<unknown>
  >
  export default ListItem
}

declare module 'cozy-ui/transpiled/react/ActionsMenu' {
  const ActionsMenu: React.ForwardRefExoticComponent<
    {
      open?: boolean
      docs?: unknown[]
      actions?: Record<
        string,
        import('cozy-ui/transpiled/react/ActionsMenu/Actions').Action
      >[]
      anchorOrigin?: {
        vertical: 'bottom' | 'center' | 'top'
        horizontal: 'left' | 'center' | 'right'
      }
      autoClose?: boolean
      autoCloseOnContextMenu?: boolean
      onClose?: () => void
      children?: React.ReactNode
    } & React.RefAttributes<HTMLElement>
  >
  export default ActionsMenu
}

declare module 'cozy-ui/transpiled/react/ActionsMenu/ActionsMenuItem' {
  const ActionsMenuItem: React.ForwardRefExoticComponent<
    import('cozy-ui/transpiled/react/ListItem').ListItemProps & {
      isListItem?: boolean
    } & React.RefAttributes<unknown>
  >
  export default ActionsMenuItem
}

declare module 'cozy-ui/transpiled/react/ActionsMenu/ActionsMenuWrapper' {
  const ActionsMenuWrapper: React.ComponentType<{
    open: boolean
    onClose?: () => void
    autoClose?: boolean
    anchorEl?: Element | null
    getContentAnchorEl?: null
    children?: React.ReactNode
  }>
  export default ActionsMenuWrapper
}

declare module 'cozy-ui/transpiled/react/Alert' {
  const Alert: React.ForwardRefExoticComponent<
    {
      className?: string
      icon?: React.ReactElement | boolean
      severity?:
        'primary' | 'secondary' | 'success' | 'error' | 'warning' | 'info'
      block?: boolean
      color?: string
      square?: boolean
      variant?: 'standard' | 'outlined' | 'filled'
      action?: React.ReactNode
      children?: React.ReactNode
    } & React.RefAttributes<HTMLDivElement>
  >
  export default Alert
}

declare module 'cozy-ui/transpiled/react/Avatar' {
  const Avatar: React.ComponentType<{
    className?: string
    size?: 'xs' | 's' | 'm' | 'l' | 'xl' | number
    textColor?: string
    color?: string
    display?: 'initial' | 'inline'
    disabled?: boolean
    children?: React.ReactNode
  }>
  export default Avatar
}

declare module 'cozy-ui/transpiled/react/Badge' {
  const Badge: React.ComponentType<{
    anchorOrigin?: {
      vertical: 'bottom' | 'top'
      horizontal: 'left' | 'right'
    }
    badgeContent?: React.ReactNode
    className?: string
    color?:
      | 'default'
      | 'success'
      | 'warning'
      | 'error'
      | 'info'
      | 'primary'
      | 'secondary'
    size?: 'small' | 'medium' | 'large'
    showZero?: boolean
    variant?: 'standard' | 'dot'
    withBorder?: boolean
    children?: React.ReactNode
  }>
  export default Badge
}

declare module 'cozy-ui/transpiled/react/CozyDialogs' {
  export interface CozyDialogProps {
    open: boolean
    size?: 'small' | 'medium' | 'large' | 'full'
    title?: React.ReactNode
    content?: React.ReactNode
    actions?: React.ReactNode
    actionsLayout?: 'row' | 'column'
    disableTitleAutoPadding?: boolean
    background?: string
    className?: string
    classes?: Record<string, string>
    onClose?: () => void
    onBack?: () => void
  }

  export const ConfirmDialog: React.ComponentType<CozyDialogProps>
  export const FixedDialog: React.ComponentType<CozyDialogProps>
}

declare module 'cozy-ui/transpiled/react/Empty' {
  const Empty: React.ComponentType<{
    icon?: React.ReactNode | React.ComponentType
    iconSize?: 'normal' | 'medium' | 'large'
    title?: React.ReactNode
    text?: React.ReactNode
    centered?: boolean
    className?: string
    children?: React.ReactNode
  }>
  export default Empty
}

declare module 'cozy-ui/transpiled/react/Layout' {
  export const Layout: React.ForwardRefExoticComponent<
    React.HTMLAttributes<HTMLDivElement> & {
      withTopBar?: boolean
      monoColumn?: boolean
    } & React.RefAttributes<HTMLDivElement>
  >
  export const Content: React.ForwardRefExoticComponent<
    React.HTMLAttributes<HTMLDivElement> & React.RefAttributes<HTMLDivElement>
  >
}

declare module 'cozy-ui/transpiled/react/SearchBar' {
  export interface SearchBarProps extends Omit<
    React.FormHTMLAttributes<HTMLFormElement>,
    'onChange' | 'onFocus' | 'onBlur'
  > {
    type?: 'button' | 'search'
    icon?: string | React.ComponentType
    size?: 'small' | 'medium' | 'large' | 'auto'
    componentsProps?: { inputBase?: Record<string, unknown> }
    value?: string
    defaultValue?: string
    placeholder?: string
    disabledClear?: boolean
    disabledFocus?: boolean
    disabledHover?: boolean
    elevation?: number
    label?: React.ReactNode
    disabled?: boolean
    onChange?: React.ChangeEventHandler<HTMLInputElement>
    onFocus?: React.FocusEventHandler<HTMLInputElement>
    onClear?: (event: React.SyntheticEvent) => void
    onBlur?: React.FocusEventHandler<HTMLInputElement>
  }

  const SearchBar: React.ForwardRefExoticComponent<
    SearchBarProps & React.RefAttributes<HTMLFormElement>
  >
  export default SearchBar
}
