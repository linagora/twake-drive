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

- `id`: the `io.cozy.files` id of a file of the user's own Drive, including one in a folder the user shares as a shared drive. A file of a shared drive the user received is not in their Drive: it shows the "file not found" error.

## Result

- The viewer fills the frame: give it the whole window. It shows the file with the actions of the Drive viewer (share, download).
- A file the viewer cannot show gets its fallback screen, with a download button.
- On a computer with Office enabled, an Office document opens in the OnlyOffice editor, inside the frame.
- The service says it is ready to use (`readyToUse`) once the file, or the error, shows: keep a loading state until then.
- Closing the viewer ends the intent with `done` and no document.
- A file that cannot be read shows an error in the frame; the caller closes it.

## Limitations

- The OnlyOffice editor does not end the intent: the caller keeps its own way to close the frame.
