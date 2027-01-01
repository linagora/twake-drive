# End-to-end tests

The end-to-end suite runs Playwright against Cozy Stack, CouchDB, and
OnlyOffice Docs Community started in one Docker Compose project. It provisions
Alice, Bob, and Charlie and installs Drive in each instance. It does not use a
native Stack or a personal OnlyOffice container.
The E2E context redirects to Drive because the Home app is not installed.
Setup enables Office viewing and editing by default for all three instances,
including when starting the development runtime with `yarn stack up`.

## Prerequisites

- Node version from `.nvmrc` and dependencies installed with `yarn install`
- Docker with the Compose plugin available as `docker compose`
- Host ports are selected automatically, starting from `18080`, `15984`,
  `16060`, and `18081`. They can be forced with `COZY_E2E_STACK_PORT`,
  `COZY_E2E_COUCHDB_PORT`, `COZY_E2E_ADMIN_PORT`, and
  `COZY_E2E_ONLYOFFICE_PORT`.
- A production build of Drive
- Playwright Chromium installed
- `unzip` available on the host to inspect downloaded ZIP archives

File-drop tests use Chromium's DevTools Protocol to drag real fixture files.
This exercises the drop handler with filesystem entries, which a scripted
`DataTransfer` cannot provide, rather than bypassing it through the upload input.

The default `cozy.localhost` names resolve to host loopback in the browser.
The stack, the Document Server, the OnlyOffice relay and a CoreDNS sidecar
share a single network namespace where every name under the root domain also
resolves to loopback: the stack answers instance URLs directly (sharing
deliveries, source downloads and save callbacks), and the office port on
loopback is relayed to the Document Server.

Prepare the environment once:

```sh
yarn build
yarn e2e:setup
```

## Run the suite

```sh
yarn e2e
```

### Call the suite from Stack CI

Call `.github/workflows/e2e.yml` with `drive-ref` set to the Drive branch, tag or
commit to test (normally `master`) and `stack-image` set to a public Docker image.
This runs the four Drive shards and the pointer job, excluding Scribe, with
their normal setup, teardown and reports. The supplied Stack image must support
pointer creation. Mutable PR tags use the latest build; re-run all Stack jobs
to rebuild the original revision.

### Test an unpublished Stack revision

1. **Choose a Stack revision.** Use a clean checkout and record its commit SHA.
2. **Build a local image** following the Stack's
   [production image documentation](https://github.com/cozy/cozy-stack/blob/master/scripts/docker/production/README.md#building-the-image).
   Use the README and Dockerfile from the chosen revision. Give the image a
   distinct tag such as `twake-stack-e2e:<sha>`; do not overwrite
   `cozy/cozy-stack:latest`. No registry push is needed.
3. **Get the image ID.** Replace `<sha>` with the chosen commit and record the
   resulting ID alongside it:

   ```sh
   STACK_IMAGE_ID=$(docker image inspect --format '{{.Id}}' 'twake-stack-e2e:<sha>')
   ```

4. **Run the E2E tests** from the Drive worktree, with `E2E_PERSIST` and
   `E2E_SKIP_TEARDOWN` unset:

   ```sh
   COZY_E2E_STACK_IMAGE="$STACK_IMAGE_ID" \
   COZY_E2E_STACK_PULL_POLICY=never \
   E2E_PROJECT_NAME="twake-e2e-stack-$(date +%s)-$$" \
   yarn e2e
   ```

   A missing image fails without pulling a replacement. Before attributing
   results to a Stack commit, verify the running image ID and `/version` against
   the build; a tag alone does not prove source identity.

5. **Return to the standard image** by running without the two
   `COZY_E2E_STACK_*` variables. The defaults are `cozy/cozy-stack:latest` and
   `pull_policy: always`.

Selecting a Stack image does not add an OnlyOffice Document Server.

The default lifecycle is destructive. It removes the E2E Compose runtime
before the suite starts and after it finishes. Use it when a clean E2E state
is wanted.

Set `E2E_WORKERS` to run the suite on several Playwright workers against the
same stack (at most 4, the default is 1):

```sh
E2E_WORKERS=2 yarn e2e
```

Each worker gets its own Alice, Bob and Charlie instances (`alice`, `bob`,
`charlie` for the first worker, then `alice1`, `bob1`, `charlie1`, and so
on), so specs that change instance state such as feature flags never collide.
Specs keep using `USERS.alice` and the other fixtures unchanged. Files are
spread across workers, and the tests of a file stay on the same worker unless
the file opts in with `test.describe.configure({ mode: 'parallel' })`, as
`z-nested-sharing.spec.ts` does for its flag combinations.

Each worktree gets its own Compose project and available host ports, so
suites from different worktrees can run concurrently.

## Reuse a local runtime

Set `E2E_PERSIST=1` to leave the runtime running and reuse it on the next run:

```sh
yarn e2e:persist
yarn e2e:persist
```

`yarn e2e:persist` sets `E2E_PERSIST=1`. Persistent runs do not run Compose
cleanup and use `--no-recreate` to keep existing containers. Stack file storage
is inside the container, so recreating it would lose uploaded contents while
retaining their CouchDB metadata. Setup is idempotent: existing instances,
Drive installations, feature flags, and contacts are reused. Use
`yarn e2e:reset` when changing the Stack image or runtime configuration; this
explicitly discards the old Stack data.

`E2E_SKIP_TEARDOWN=1` is kept as a compatibility alias for `E2E_PERSIST=1`.
Use `E2E_PERSIST` in new commands.

## Reset a persistent runtime

To explicitly discard the current runtime data before running the suite while
keeping the newly provisioned runtime afterwards:

```sh
yarn e2e:reset
```

`yarn e2e:reset` sets both `E2E_PERSIST=1` and `E2E_RESET=1`. `E2E_RESET=1`
runs `docker compose down --volumes` before startup. Without `E2E_PERSIST=1`,
the normal teardown also runs after the suite.

To remove the runtime without running tests:

```sh
E2E_PROJECT_NAME=$(node -p "require('./e2e/.e2e-ports.json').projectName")
docker compose -f docker-compose.e2e.yml --profile pointers \
  --project-name "$E2E_PROJECT_NAME" down --volumes
```

## Isolate a test runtime

By default, the E2E suite derives a project name from the current worktree
path, such as `twake-e2e-twake-drive-1a2b3c4d`. Use `E2E_PROJECT_NAME` to
override that identity:

```sh
E2E_PROJECT_NAME=custom-harness yarn e2e
```

Existing `.e2e-ports.json` and `.dev-ports.json` configurations keep their saved
project identity and ports when the Office port is added, preserving the dev
instance domains. Run the port migration regression checks without starting
Docker:

```sh
node --test e2e/helpers/ports.spec.js
```

The harness applies this explicit Compose identity to every startup, lifecycle,
and teardown command. Concurrent suites launched from the same worktree must
use distinct project names and explicit, non-overlapping port overrides because
they share the same saved configuration file.

The Compose project provides Docs on
`http://onlyoffice.<root-domain>:<office-port>`. The browser and Stack reach
Docs through that origin; Docs reaches the three Stack instance domains for
source downloads and save callbacks, signed with a fixed JWT secret that the
Stack requires.
`e2e/tests/onlyoffice-edit.spec.ts` checks that an edit reaches the stored file
through the save callback. Published ports bind to host loopback;
this configuration is intended for disposable tests, not deployment.

Check the Office integration with a normal Word document:

```sh
yarn e2e e2e/tests/onlyoffice-open.spec.ts --project=chromium
```

The test uploads a DOCX, opens it from the Drive file list, and checks the
Stack's editor configuration and the loaded editor UI. PDF editing tests need
both the PDF frontend changes and a Stack image built from a revision that
includes the PDF Office backend; `cozy/cozy-stack:latest` is not proof of PDF
support.

The Document Server has the scribe plugin of the worktree
(`plugins/onlyoffice-scribe/build`, built by the global setup).
`e2e/tests/onlyoffice-scribe.spec.ts` plays its selection cases on real
documents, see `e2e/fixtures/scribe/README.md`.
`e2e/tests/onlyoffice-scribe-ui.spec.ts` checks Drive's chrome around the
scribe: its button, its panel and the assistant in it. Both specs install the
assistant from the registry `stable` channel on the instance of Alice and turn
on `cozy.assistant.enabled` for their tests, then restore the default flags; the
rest of the suite runs without the app and the flag. The stack has no LLM, so
no test waits for an answer of the assistant. The tests of both specs are
tagged `@e2e-scribe`:

```sh
yarn e2e --grep @e2e-scribe --project=chromium
```

The E2E workflow runs them in a job of their own, `Scribe E2E`. The main
Drive suite excludes Scribe and pointer tests and is split into shards
(`Drive E2E (1)`, …), each with its own stack.

## Docs and Grist pointer journeys

The pointer journeys install the Docs and Grist manifests as local test apps and
use a disposable RabbitMQ broker. The test app sends the Stack a pointer
creation command for the folder passed by Drive, then displays a test document.
It does not run the real Docs or Grist applications or check their permissions.
The fixture manifests and icons come from `twake-docs` at
`9039a98ea2bdb881daf7c57b64f19442afed7ad9` and `twake-grist` at
`daaa4cc0fb45b0b1360f3cc38fe34606bf084c61`, respectively.

The standard published Stack image predates pointer creation. CI builds
`linagora/cozy-stack` at revision `a7bd45d63547f202474ad946eb5a708883477de3`
for these tests.
To run them locally, build that revision as a separate image following the
Stack image instructions above, then run:

```sh
E2E_POINTERS=1 COZY_E2E_STACK_IMAGE=twake-stack-e2e:a7bd45d \
  COZY_E2E_STACK_PULL_POLICY=never \
  yarn e2e --grep @e2e-pointer --project=chromium
```

Without `E2E_POINTERS=1`, the pointer tests are skipped and the usual suite
uses its normal Stack image. The pointer broker and its data belong to the
same disposable Compose project as the rest of the test runtime.

## Debugging and reports

```sh
# Run headed with the Playwright inspector
yarn e2e:debug

# Open the last HTML report
yarn e2e:report
```
