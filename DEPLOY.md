# Docs in Drive build for the dev platform

This branch holds the built Twake Drive app of the Docs in Drive work
(linagora/twake-drive#4676) rebased on master, source commit `f87270c2e`, at
its root. Nothing here is meant to be edited: the branch is rebuilt from the
source branch after each change.

Install or update the app on an instance from this branch:

```sh
cozy-stack apps install drive git://github.com/linagora/twake-drive.git#build-docs-in-drive-dev --domain <instance>
# or, when drive is already installed
cozy-stack apps update drive git://github.com/linagora/twake-drive.git#build-docs-in-drive-dev --domain <instance>
```

The pointer files only show with the flag `drive.docs-v2.enabled`; without it
this build behaves as master. Keep `drive.lasuitedocs.enabled` off.
