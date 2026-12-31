import { getFileNameErrorMessage } from './helpers'

// cozy-stack-client ships no types for this module
const { default: FileCollection } = jest.requireActual<{
  default: new (
    doctype: string,
    stackClient: object
  ) => {
    createDirectory: (attributes: {
      name: string
      dirId: string
    }) => Promise<unknown>
  }
}>('cozy-stack-client/dist/FileCollection')

const t = (key: string, options?: Record<string, string>): string =>
  `${key} ${JSON.stringify(options ?? {})}`

// cozy-stack-client refuses these names before it sends any request
const getRefusal = async (name: string): Promise<unknown> => {
  const collection = new FileCollection('io.cozy.files', {})
  try {
    await collection.createDirectory({ name, dirId: 'io.cozy.files.root-dir' })
  } catch (error) {
    return error
  }
  throw new Error(`cozy-stack-client accepted the name "${name}"`)
}

// Issue #4333: creating a folder with a refused name must name the problem
describe('getFileNameErrorMessage', () => {
  it.each([
    [
      'a/b',
      'alert.file_name_illegal_characters {"fileName":"a/b","characters":"/"}'
    ],
    ['..', 'alert.file_name_illegal_name {"fileName":".."}'],
    ['   ', 'alert.file_name_missing {}']
  ])('names why %j is refused', async (name, expected) => {
    const error = await getRefusal(name)

    expect(getFileNameErrorMessage(error, name, t)).toBe(expected)
  })

  it('leaves any other failure to the caller', () => {
    const error = new Error('Failed to fetch')

    expect(getFileNameErrorMessage(error, 'Reports', t)).toBe(null)
  })
})
