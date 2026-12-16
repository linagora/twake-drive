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
    file: import('components/FolderPicker/types').File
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
    options: { pathname: string }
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
    arg1: (((props?: T) => Action) | boolean)[],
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
    icon: string | React.ComponentType
  }>
  export const NavText: React.ComponentType
  export const NavItem: React.ComponentType
  export const NavLink: { className: string; activeClassName: string }
}

declare module 'cozy-ui/transpiled/react/Typography' {
  const Typography: React.ComponentType<{
    variant?: string
    color?: string
    noWrap?: boolean
    className?: string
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
