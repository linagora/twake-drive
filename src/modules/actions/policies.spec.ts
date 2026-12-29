import type { IOCozyFile } from 'cozy-client/types/types'

import {
  filterActionsByPolicy,
  hasAnyInfectedFile,
  buildPolicyContext,
  ACTION_POLICIES
} from './policies'
import type { DriveAction, ActionPolicyContext } from './types'

// Mock cozy-client isDirectory
jest.mock('cozy-client/dist/models/file', () => ({
  isDirectory: jest.fn((file: { type?: string }) => file.type === 'directory')
}))

describe('policies', () => {
  // Helper to create a wrapped action (as returned by makeActions)
  const createWrappedAction = (
    name: string,
    options: Partial<DriveAction> = {}
  ): Record<string, DriveAction> => ({
    [name]: {
      name,
      ...options
    }
  })

  // Helper to create a mock file
  const createMockFile = (
    id: string,
    options: {
      infected?: boolean
      trashed?: boolean
      type?: 'file' | 'directory'
      pending?: boolean
    } = {}
  ): Partial<IOCozyFile> => ({
    _id: id,
    type: options.type ?? 'file',
    trashed: options.trashed ?? false,
    ...(options.infected && { antivirus_scan: { status: 'infected' } }),
    ...(options.pending && { antivirus_scan: { status: 'pending' } })
  })

  describe('buildPolicyContext', () => {
    it('should detect infected files', () => {
      const files = [
        createMockFile('file1', { infected: true }),
        createMockFile('file2')
      ] as IOCozyFile[]

      const ctx = buildPolicyContext(files)

      expect(ctx.hasInfectedFile).toBe(true)
    })

    it('should detect folders', () => {
      const files = [
        createMockFile('folder1', { type: 'directory' })
      ] as IOCozyFile[]

      const ctx = buildPolicyContext(files)

      expect(ctx.hasFolder).toBe(true)
    })

    it('should detect a folder under the trash', () => {
      const folder = {
        ...createMockFile('folder1', { type: 'directory' }),
        path: '/.cozy_trash/Old'
      } as IOCozyFile

      const ctx = buildPolicyContext([folder])

      expect(ctx.hasTrashedFile).toBe(true)
    })

    it('should detect a trashed file among live ones', () => {
      const files = [
        createMockFile('file1', { trashed: true }),
        createMockFile('file2', { trashed: false })
      ] as IOCozyFile[]

      const ctx = buildPolicyContext(files)

      expect(ctx.hasTrashedFile).toBe(true)
    })
  })

  describe('ACTION_POLICIES', () => {
    it('should have all expected policies registered', () => {
      const policyNames = ACTION_POLICIES.map(p => p.name)

      expect(policyNames).toContain('infection')
      expect(policyNames).toContain('notScanned')
      expect(policyNames).toContain('multipleFiles')
      expect(policyNames).toContain('folders')
      expect(policyNames).toContain('trashed')
    })

    describe('notScanned policy', () => {
      const notScannedPolicy = ACTION_POLICIES.find(
        p => p.name === 'notScanned'
      )

      if (!notScannedPolicy) {
        throw new Error('notScanned policy not found')
      }

      it('should allow action when no pending files', () => {
        const action = { allowNotScannedFiles: false }
        const ctx = { hasNotScannedFile: false } as ActionPolicyContext

        expect(notScannedPolicy.allows(action, ctx)).toBe(true)
      })

      it('should block action when pending files and not allowed', () => {
        const action = { allowNotScannedFiles: false }
        const ctx = { hasNotScannedFile: true } as ActionPolicyContext

        expect(notScannedPolicy.allows(action, ctx)).toBe(false)
      })

      it('should allow action when pending files and explicitly allowed', () => {
        const action = { allowNotScannedFiles: true }
        const ctx = { hasNotScannedFile: true } as ActionPolicyContext

        expect(notScannedPolicy.allows(action, ctx)).toBe(true)
      })
    })
  })

  describe('filterActionsByPolicy', () => {
    it('should return all actions when no policy restrictions apply', () => {
      const actions = [
        createWrappedAction('download'),
        createWrappedAction('share'),
        createWrappedAction('trash')
      ]
      const files = [createMockFile('file1')] as IOCozyFile[]

      const result = filterActionsByPolicy(actions, files)

      expect(result).toHaveLength(3)
    })

    it('should filter out actions blocked by infection policy', () => {
      const actions = [
        createWrappedAction('download', { allowInfectedFiles: false }),
        createWrappedAction('share', { allowInfectedFiles: false }),
        createWrappedAction('trash', { allowInfectedFiles: true })
      ]
      const files = [
        createMockFile('file1', { infected: true })
      ] as IOCozyFile[]

      const result = filterActionsByPolicy(actions, files)

      expect(result).toHaveLength(1)
      expect(Object.keys(result[0])[0]).toBe('trash')
    })

    it('should filter out actions blocked by multiple files policy', () => {
      const actions = [
        createWrappedAction('download'),
        createWrappedAction('rename', { allowMultiple: false }),
        createWrappedAction('trash')
      ]
      const files = [
        createMockFile('file1'),
        createMockFile('file2')
      ] as IOCozyFile[]

      const result = filterActionsByPolicy(actions, files)

      expect(result).toHaveLength(2)
      expect(result.map(a => Object.keys(a)[0])).toEqual(['download', 'trash'])
    })

    it('should filter out actions blocked by trashed policy', () => {
      const actions = [
        createWrappedAction('download'),
        createWrappedAction('restore', { allowTrashed: true }),
        createWrappedAction('share')
      ]
      const files = [createMockFile('file1', { trashed: true })] as IOCozyFile[]

      const result = filterActionsByPolicy(actions, files)

      expect(result).toHaveLength(1)
      expect(Object.keys(result[0])[0]).toBe('restore')
    })

    it('should handle empty files array', () => {
      const actions = [
        createWrappedAction('download'),
        createWrappedAction('trash')
      ]
      const files: IOCozyFile[] = []

      const result = filterActionsByPolicy(actions, files)

      expect(result).toHaveLength(2)
    })
  })

  describe('hasAnyInfectedFile', () => {
    it('should return false when no files are infected', () => {
      const files = [
        createMockFile('file1'),
        createMockFile('file2')
      ] as IOCozyFile[]

      const result = hasAnyInfectedFile(files)

      expect(result).toBe(false)
    })

    it('should return true when at least one file is infected', () => {
      const files = [
        createMockFile('file1', { infected: true }),
        createMockFile('file2')
      ] as IOCozyFile[]

      const result = hasAnyInfectedFile(files)

      expect(result).toBe(true)
    })
  })
})
