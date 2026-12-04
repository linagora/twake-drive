# Open Intent

The Open intent shows one file of the user's Drive in the Drive viewer, full frame, inside the calling app. Twake Mail uses it to open an attachment the user saved to Drive.

It uses the usual Cozy intent lifecycle (`ready`, then `done`, `error` or `cancel`). This page describes only the Open-specific contract.

## Request

```ts
action = "OPEN";
type = "io.cozy.files";
```

Pass the file to open as the intent data:

```json
{ "id": "file-id" }
```

- `id`: the `io.cozy.files` id of a file of the user's own Drive, including one in a folder the user shares as a shared drive. A file of a shared drive the user received is not in their Drive: it does not open.

## Result

- The viewer fills the frame: give it the whole window. It shows the file with the actions of the Drive viewer (share, download), and a button that opens the file in Drive in a new tab.
- A file the viewer cannot show gets its fallback screen, with a download button.
- On a computer with Office enabled, an Office document opens in the OnlyOffice editor, inside the frame. In the intent the editor has no link to the rest of Drive, and the same new tab button.
- The service says it is ready to use (`readyToUse`) once the file, or the error, shows: keep a loading state until then.
- Closing the viewer ends the intent with `done` and no document. So does leaving the sharing of the file, giving up a file deleted meanwhile, or destroying a file in the trash, in the editor.
- A file that is not in the user's Drive, or that they cannot access, shows a message that says so. Any other error shows a general message. The caller closes the frame.
- The caller learns nothing about the file through the intent.

## Limitations

- The Drive PDF editor opens in Drive, not in the frame. If OnlyOffice PDF editing is unavailable, the PDF preview offers “Open in a new tab” instead of “Edit”.
- The OnlyOffice editor has no close button: the caller keeps its own way to close the frame.
- Reloading the frame cancels the intent. The editor does it when the user loads the new version of a document changed elsewhere: open the file again.
- The editor offers no AI summary in the intent: its paywall is a page of Drive.
- A document shared from another instance opens in the viewer, not in the editor of that instance.
