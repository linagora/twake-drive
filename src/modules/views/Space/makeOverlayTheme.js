import AnchorDocumentPopper from './AnchorDocumentPopper'

export const makeOverlayTheme = overlay => outerTheme => {
  const container = () => overlay.getBody()
  return {
    ...outerTheme,
    props: {
      ...outerTheme.props,
      MuiDialog: { ...outerTheme.props?.MuiDialog, container },
      MuiDrawer: { ...outerTheme.props?.MuiDrawer, container },
      MuiAutocomplete: {
        ...outerTheme.props?.MuiAutocomplete,
        PopperComponent: AnchorDocumentPopper
      }
    }
  }
}
