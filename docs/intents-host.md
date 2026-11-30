# Intents host

Drive serves its intents through an intent channel (intents V2): the stack opens a channel at the first intent a page sends to Drive, loads `/intents/host?channel=<id>` in a frame that the page keeps, and every later intent of that page to Drive is a message to that frame, with no call to the stack. The V1 page at `/intents` is unchanged.

The manifest declares the host with `"intents_host": "/intents/host"`. The protocol is implemented by `@linagora/twake-sdk` (`serveIntents` here, `createIntentClient` in the callers).

## What the host serves

Every intent of the manifest, with the contracts of their V1 pages:

| Intent | Screen | Contract |
| --- | --- | --- |
| `LOOKUP io.cozy.files` | none | [lookup-intent.md](lookup-intent.md) |
| `UPLOAD io.cozy.files` | none | [upload-intent.md](upload-intent.md); `progress` reaches the caller's `onProgress` |
| `PICK io.cozy.files` | yes | [file-picker-intent.md](file-picker-intent.md) |
| `MOVE io.cozy.files` | yes | [move-intent.md](move-intent.md) |

`OPEN io.cozy.files` and `OPEN io.cozy.suggestions` have no handler, in V1 either: the host answers them with "method not found".

## Loading

The page (`src/targets/intents-host`) loads cozy-client only. Each handler loads its code on first use:

- `LOOKUP` and `UPLOAD` load their module, without React.
- `PICK` and `MOVE` load the view (`src/modules/services/host/IntentHostView.jsx`): the providers of the V1 page (i18n, sharing, dataproxy, realtime and flags plugins) are mounted once, and each request gets a fresh subtree under them, so a second `PICK` starts at the root folder with no selection.

The V1 components (`Picker`, `MoveIntent`) run unchanged, with the request wrapped as a V1 service: `notifyReadyToUse` asks the caller to show the frame, `terminate`, `cancel` and `throw` answer the request.

One request is on screen at a time: another `PICK` or `MOVE` meanwhile is answered `busy`. Headless requests run concurrently.
