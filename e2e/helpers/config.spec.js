const assert = require('node:assert/strict')
const { test } = require('node:test')
const jiti = require('jiti')(__filename)

const { COMPOSE_FILE, composeArgs } = jiti('./config.ts')

test('review: teardown includes the pointer profile when pointer tests are disabled', t => {
  const previous = process.env.E2E_POINTERS
  delete process.env.E2E_POINTERS
  t.after(() => {
    if (previous === undefined) delete process.env.E2E_POINTERS
    else process.env.E2E_POINTERS = previous
  })
  const project = process.env.E2E_PROJECT_NAME
  process.env.E2E_PROJECT_NAME = 'twake-e2e-cleanup'
  t.after(() => {
    if (project === undefined) delete process.env.E2E_PROJECT_NAME
    else process.env.E2E_PROJECT_NAME = project
  })

  assert.deepEqual(composeArgs('down', '--volumes'), [
    'compose',
    '--file',
    COMPOSE_FILE,
    '--profile',
    'pointers',
    '--project-name',
    'twake-e2e-cleanup',
    'down',
    '--volumes'
  ])
})
