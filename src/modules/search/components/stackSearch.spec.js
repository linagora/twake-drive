import { models } from 'cozy-client'
import flag from 'cozy-flags'

import {
  makeNormalizedStackHit,
  resetStackSearchAvailability,
  isStackSearchUnavailable,
  searchFilesOnStack
} from './helpers'

models.file.shouldBeOpenedByOnlyOffice = jest.fn(() => false)

const makeClient = search => ({ collection: () => ({ search }) })

describe('makeNormalizedStackHit', () => {
  it('routes an own file to its folder', () => {
    expect(
      makeNormalizedStackHit({
        _id: 'f1',
        type: 'file',
        name: 'a.txt',
        mime: 'text/plain',
        dir_id: 'd1',
        path: '/Documents/a.txt'
      })
    ).toEqual({
      id: 'f1',
      type: 'file',
      name: 'a.txt',
      mime: 'text/plain',
      class: undefined,
      path: '/Documents',
      url: '/folder/d1/file/f1',
      parentUrl: '/folder/d1',
      openOn: 'drive',
      snippet: null
    })
  })

  it('keeps the snippet of a hit found by its text', () => {
    const highlight = {
      field: 'content',
      text: 'Sales and invoices',
      ranges: [[10, 8]]
    }
    const file = makeNormalizedStackHit({
      _id: 'f1',
      type: 'file',
      name: 'a.txt',
      dir_id: 'd1',
      path: '/a.txt',
      meta: { highlights: [highlight] }
    })
    expect(file.snippet).toEqual(highlight)
  })

  it('routes shared drive files and folders to the shared drive', () => {
    const file = makeNormalizedStackHit({
      _id: 'f1',
      type: 'file',
      name: 'a.txt',
      dir_id: 'd1',
      path: '/Team/a.txt',
      driveId: 's1'
    })
    expect(file.url).toBe('/shareddrive/s1/d1/file/f1')
    expect(file.parentUrl).toBe('/shareddrive/s1/d1')
    expect(file.path).toBe('/Team')

    const dir = makeNormalizedStackHit({
      _id: 'd2',
      type: 'directory',
      name: 'Specs',
      dir_id: 'd1',
      path: '/Team/Specs',
      driveId: 's1'
    })
    expect(dir.url).toBe('/shareddrive/s1/d2')
    expect(dir.path).toBe('/Team/Specs')
  })

  it('routes the shortcuts and the notes to their apps', () => {
    const shortcut = {
      _id: 'f1',
      type: 'file',
      class: 'shortcut',
      dir_id: 'd1',
      path: '/a.url'
    }
    expect(makeNormalizedStackHit(shortcut).url).toBe('/external/f1')
    expect(makeNormalizedStackHit({ ...shortcut, driveId: 's1' }).url).toBe(
      '/external/s1/f1'
    )

    const note = {
      _id: 'f2',
      type: 'file',
      name: 'a.cozy-note',
      dir_id: 'd1',
      path: '/a.cozy-note'
    }
    expect(makeNormalizedStackHit(note)).toMatchObject({
      url: '/n/f2',
      openOn: 'notes'
    })
    expect(makeNormalizedStackHit({ ...note, driveId: 's1' })).toMatchObject({
      url: '/note/s1/f2',
      openOn: 'drive'
    })
  })

  it('routes PDFs to the viewer even if Office recognizes them', () => {
    models.file.shouldBeOpenedByOnlyOffice.mockReturnValue(true)
    const pdf = {
      _id: 'pdf',
      type: 'file',
      name: 'a.pdf',
      mime: 'application/pdf',
      class: 'pdf',
      dir_id: 'd1',
      path: '/Team/a.pdf'
    }
    expect(makeNormalizedStackHit(pdf).url).toBe('/folder/d1/file/pdf')
    expect(makeNormalizedStackHit({ ...pdf, driveId: 's1' }).url).toBe(
      '/shareddrive/s1/d1/file/pdf'
    )
    models.file.shouldBeOpenedByOnlyOffice.mockReturnValue(false)
  })

  it('opens a single-file shared drive PDF without linking to the owner’s folder', () => {
    const hit = makeNormalizedStackHit({
      _id: 'pdf',
      type: 'file',
      name: 'a.pdf',
      mime: 'application/pdf',
      class: 'pdf',
      dir_id: 'owner-private-folder',
      path: '/a.pdf',
      driveId: 's1'
    })

    expect(hit.url).toBe('/shareddrive/s1/file/pdf')
    expect(hit.parentUrl).toBe(null)
  })

  it('routes the OnlyOffice files to the editor', () => {
    models.file.shouldBeOpenedByOnlyOffice.mockReturnValueOnce(true)
    const file = makeNormalizedStackHit(
      {
        _id: 'f1',
        type: 'file',
        name: 'a.docx',
        dir_id: 'd1',
        path: '/a.docx'
      },
      true
    )
    expect(file.url).toContain('/onlyoffice/f1')
  })
})

describe('searchFilesOnStack', () => {
  beforeEach(() => {
    resetStackSearchAvailability()
    flag.mockImplementation(name => name === 'cozy.search.stack.enabled')
  })

  afterEach(() => {
    flag.mockReturnValue(false)
  })

  it('does not ask the stack when the flag is off', async () => {
    flag.mockReturnValue(false)
    const search = jest.fn()
    expect(isStackSearchUnavailable()).toBe(true)
    expect(await searchFilesOnStack(makeClient(search), 'a')).toBe(null)
    expect(search).not.toHaveBeenCalled()
  })

  it('can ask the stack when the flag is on', () => {
    expect(isStackSearchUnavailable()).toBe(false)
  })

  it('returns a page of normalized files', async () => {
    const search = jest.fn().mockResolvedValue({
      data: [
        { _id: 'f1', type: 'file', name: 'a.txt', dir_id: 'd1', path: '/a.txt' }
      ],
      cursor: 'next'
    })
    const page = await searchFilesOnStack(makeClient(search), 'a', {
      limit: 25,
      cursor: 'c1'
    })
    expect(search).toHaveBeenCalledWith('a', { limit: 25, cursor: 'c1' })
    expect(page.cursor).toBe('next')
    expect(page.files[0].url).toBe('/folder/d1/file/f1')
  })

  it('routes PDFs from both stack pages to their viewers', async () => {
    const pdf = {
      _id: 'p1',
      type: 'file',
      name: 'a.pdf',
      mime: 'application/pdf',
      class: 'pdf',
      dir_id: 'd1',
      path: '/a.pdf'
    }
    const search = jest
      .fn()
      .mockResolvedValueOnce({ data: [pdf], cursor: 'next' })
      .mockResolvedValueOnce({
        data: [{ ...pdf, _id: 'p2', path: '/Team/a.pdf', driveId: 's1' }],
        cursor: null
      })
    const client = makeClient(search)
    const first = await searchFilesOnStack(client, 'pdf', { limit: 1 })
    const second = await searchFilesOnStack(client, 'pdf', {
      limit: 1,
      cursor: first.cursor
    })
    expect(first.files[0].url).toBe('/folder/d1/file/p1')
    expect(second.files[0].url).toBe('/shareddrive/s1/d1/file/p2')
    expect(second.cursor).toBe(null)
  })

  it.each([
    [404, true, 1],
    [503, false, 2]
  ])(
    'returns null after a %s, stops asking the stack: %s',
    async (status, unavailable, calls) => {
      const search = jest.fn().mockRejectedValue({ status })
      const client = makeClient(search)
      expect(await searchFilesOnStack(client, 'a')).toBe(null)
      expect(isStackSearchUnavailable()).toBe(unavailable)
      expect(await searchFilesOnStack(client, 'b')).toBe(null)
      expect(search).toHaveBeenCalledTimes(calls)
    }
  )

  it('returns null without the cozy-client method', async () => {
    expect(await searchFilesOnStack(makeClient(undefined), 'a')).toBe(null)
  })

  it('throws the other errors', async () => {
    const search = jest.fn().mockRejectedValue({ status: 500 })
    await expect(searchFilesOnStack(makeClient(search), 'a')).rejects.toEqual({
      status: 500
    })
  })
})
