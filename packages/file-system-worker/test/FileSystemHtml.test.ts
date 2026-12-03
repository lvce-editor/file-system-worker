import { beforeEach, expect, jest, test } from '@jest/globals'
import { DirentType } from '@lvce-editor/constants'
import * as FileHandlePermissionType from '../src/parts/FileHandlePermissionType/FileHandlePermissionType.ts'
import * as FileHandleType from '../src/parts/FileHandleType/FileHandleType.ts'
import { FileNotFoundError } from '../src/parts/FileNotFoundError/FileNotFoundError.ts'

beforeEach(() => {
  jest.resetAllMocks()
})

const mockGetChildHandles = jest.fn<() => Promise<readonly Readonly<Pick<FileSystemHandle, 'kind' | 'name'>>[]>>()
const mockGetFileHandle = jest.fn<(handle: object, name: string, options?: Readonly<FileSystemGetFileOptions>) => Promise<object>>()
const mockQueryPermission = jest.fn<() => Promise<PermissionState>>()
const mockRequestPermission = jest.fn<() => Promise<PermissionState>>()
const mockGetHandle = jest.fn<(uri: string) => Promise<object | undefined>>()
const mockRemoveHandle = jest.fn<(uri: string) => void>()

jest.unstable_mockModule('../src/parts/FileSystemDirectoryHandle/FileSystemDirectoryHandle.ts', () => ({
  getChildHandles: mockGetChildHandles,
  getFileHandle: mockGetFileHandle,
}))

jest.unstable_mockModule('../src/parts/FileSystemHandlePermission/FileSystemHandlePermission.ts', () => ({
  queryPermission: mockQueryPermission,
  requestPermission: mockRequestPermission,
}))

jest.unstable_mockModule('../src/parts/PersistentFileHandle/PersistentFileHandle.ts', () => ({
  addHandle: jest.fn(),
  addHandles: jest.fn(),
  getHandle: mockGetHandle,
  removeHandle: mockRemoveHandle,
}))

const FileSystemHtml = await import('../src/parts/FileSystemHtml/FileSystemHtml.ts')

class NotAllowedError extends Error {
  constructor() {
    super('The request is not allowed by the user agent or the platform in the current context.')
    this.name = 'NotAllowedError'
  }
}

class UserActivationRequiredError extends Error {
  constructor() {
    super('User activation is required to request permissions.')
  }
}

class NoErrorThrownError extends Error {}

const getError = async (promise: Readonly<Promise<unknown>>): Promise<unknown> => {
  try {
    await promise
    throw new NoErrorThrownError()
  } catch (error) {
    return error
  }
}

test('exists - exists', async () => {
  mockGetHandle.mockResolvedValue({})
  await expect(FileSystemHtml.exists('html:///test')).resolves.toBe(true)
})

test('exists - does not exist', async () => {
  mockGetHandle.mockResolvedValue(undefined)
  await expect(FileSystemHtml.exists('html:///test')).resolves.toBe(false)
})

test('readDirWithFileTypes', async () => {
  mockGetHandle.mockImplementation(async () => {
    return {}
  })
  mockGetChildHandles.mockImplementation(async () => {
    return [
      {
        kind: FileHandleType.File,
        name: 'file-1.txt',
      },

      {
        kind: FileHandleType.Directory,
        name: 'folder-2',
      },
    ]
  })

  expect(await FileSystemHtml.readDirWithFileTypes('html:///test-folder')).toEqual([
    {
      name: 'file-1.txt',
      type: DirentType.File,
    },
    {
      name: 'folder-2',
      type: DirentType.Directory,
    },
  ])
})

test('readDirWithFileTypes - error', async () => {
  mockGetHandle.mockImplementation(async () => {
    return {}
  })
  mockGetChildHandles.mockImplementation(async () => {
    throw new TypeError('x is not a function')
  })
  await expect(FileSystemHtml.readDirWithFileTypes('test-folder')).rejects.toThrow(
    new Error('failed to read directory: failed to get child handles: TypeError: x is not a function'),
  )
})

test('readDirWithFileTypes - not allowed - fallback succeeds', async () => {
  mockGetHandle.mockImplementation(async () => {
    return {}
  })
  let i = 0
  let j = 0
  mockRequestPermission.mockImplementation(async () => {
    return FileHandlePermissionType.Granted
  })
  mockQueryPermission.mockImplementation(async () => {
    switch (i++) {
      case 0:
        return FileHandlePermissionType.Prompt
      case 1:
        return FileHandlePermissionType.Granted
      default:
        return FileHandlePermissionType.Denied
    }
  })
  mockGetChildHandles.mockImplementation(async () => {
    if (j++ === 0) {
      throw new NotAllowedError()
    }
    return [
      {
        kind: FileHandleType.File,
        name: 'file-1.txt',
      },
      {
        kind: FileHandleType.Directory,
        name: 'folder-2',
      },
    ]
  })
  expect(await FileSystemHtml.readDirWithFileTypes('test-folder')).toEqual([
    {
      name: 'file-1.txt',
      type: DirentType.File,
    },
    {
      name: 'folder-2',
      type: DirentType.Directory,
    },
  ])
})

test('readDirWithFileTypes - not allowed - fallback fails', async () => {
  mockGetHandle.mockImplementation(async () => {
    return {}
  })
  let i = 0
  let j = 0
  mockRequestPermission.mockImplementation(async () => {
    return FileHandlePermissionType.Granted
  })
  mockQueryPermission.mockImplementation(async () => {
    switch (i++) {
      case 0:
        return FileHandlePermissionType.Prompt
      case 1:
        return FileHandlePermissionType.Granted
      default:
        return FileHandlePermissionType.Denied
    }
  })
  mockGetChildHandles.mockImplementation(async () => {
    const error = j++ === 0 ? new NotAllowedError() : new TypeError('x is not a function')
    throw error
  })
  await expect(FileSystemHtml.readDirWithFileTypes('test-folder')).rejects.toThrow(new Error('failed to read directory: TypeError: x is not a function'))
})

test('readDirWithFileTypes - error - user activation required', async () => {
  mockGetHandle.mockImplementation(async () => {
    return {}
  })
  let i = 0
  let j = 0
  mockRequestPermission.mockImplementation(async () => {
    return FileHandlePermissionType.Granted
  })
  mockQueryPermission.mockImplementation(async () => {
    switch (i++) {
      case 0:
        return FileHandlePermissionType.Prompt
      case 1:
        return FileHandlePermissionType.Granted
      default:
        return FileHandlePermissionType.Denied
    }
  })
  mockGetChildHandles.mockImplementation(async () => {
    const error = j++ === 0 ? new NotAllowedError() : new UserActivationRequiredError()
    throw error
  })
  await expect(FileSystemHtml.readDirWithFileTypes('test-folder')).rejects.toThrow(
    new Error('failed to read directory: User activation is required to request permissions.'),
  )
})

test.skip('writeFile - not allowed', async () => {
  expect(await FileSystemHtml.readDirWithFileTypes('test-folder')).toEqual([])
})

test('readFile', async () => {
  mockGetHandle.mockImplementation(async () => {
    return {
      getFile(): { text: () => string } {
        return {
          text(): string {
            return 'test'
          },
        }
      },
    }
  })
  expect(await FileSystemHtml.readFile('html:///test/file.txt')).toBe('test')
})

test('readFile - Firefox file picker fallback is persisted as a read-only File', async () => {
  const file = new File(['selected content'], 'test.txt', { type: 'text/plain' })
  mockGetHandle.mockResolvedValue({ file, kind: 'file', name: file.name, readonly: true })
  expect(await FileSystemHtml.readFile('html:///test.txt')).toBe('selected content')
  await expect(FileSystemHtml.isReadonly('html:///test.txt')).resolves.toBe(true)
  await expect(FileSystemHtml.writeFile('html:///test.txt', 'changed')).rejects.toThrow('File test.txt is read-only')
})

test('readFile - not found', async () => {
  let i = 0
  mockGetHandle.mockImplementation(async () => {
    if (i++ === 0) {
      return undefined
    }
    return {}
  })
  mockGetFileHandle.mockImplementation(async () => {
    throw new DOMException('A requested file or directory could not be found at the time an operation was processed.', 'NotFoundError')
  })
  const error = await getError(FileSystemHtml.readFile('/test/not-found.txt'))
  expect(error).toBeInstanceOf(FileNotFoundError)
  expect((error as Error).message).toBe("File not found '/test/not-found.txt'")
})

test('writeFile - creates missing file', async () => {
  const write = jest.fn()
  const close = jest.fn()
  const createWritable = jest.fn(() => {
    return {
      close,
      write,
    }
  })
  mockGetHandle.mockImplementation(async (uri) => {
    switch (uri) {
      case 'html:///test':
        return {}
      default:
        return undefined
    }
  })
  mockGetFileHandle.mockImplementation(async (handle, name, options) => {
    expect(handle).toEqual({})
    expect(name).toBe('new-file.txt')
    expect(options).toEqual({
      create: true,
    })
    return {
      createWritable,
    }
  })

  await FileSystemHtml.writeFile('html:///test/new-file.txt', 'hello')

  expect(mockGetFileHandle).toHaveBeenCalledTimes(1)
  expect(createWritable).toHaveBeenCalledTimes(1)
  expect(write).toHaveBeenCalledTimes(1)
  expect(write).toHaveBeenCalledWith('hello')
  expect(close).toHaveBeenCalledTimes(1)
})

test('writeBlob - creates missing file with the original binary content', async () => {
  const blob = new Blob([new Uint8Array([0, 255, 42])], { type: 'image/png' })
  const write = jest.fn()
  const close = jest.fn()
  const createWritable = jest.fn(() => ({ close, write }))
  const handle = { createWritable }
  mockGetHandle.mockImplementation(async (uri) => (uri === 'html:///test' ? {} : undefined))
  mockGetFileHandle.mockResolvedValue(handle)

  await FileSystemHtml.writeBlob('html:///test/image (2).png', blob)

  expect(mockGetFileHandle).toHaveBeenCalledWith(expect.anything(), 'image (2).png', { create: true })
  expect(write).toHaveBeenCalledWith(blob)
  expect(close).toHaveBeenCalledTimes(1)
})

test('remove - file', async () => {
  const removeEntry = jest.fn()
  mockGetHandle.mockImplementation(async (uri) => {
    switch (uri) {
      case 'html:///test':
        return {
          removeEntry,
        }
      case 'html:///test/file.txt':
        return {
          kind: FileHandleType.File,
        }
      default:
        return undefined
    }
  })
  mockRemoveHandle.mockImplementation(() => {})
  await FileSystemHtml.remove('html:///test/file.txt')
  expect(removeEntry).toHaveBeenCalledTimes(1)
  expect(removeEntry).toHaveBeenCalledWith('file.txt')
  expect(mockRemoveHandle).toHaveBeenCalledTimes(1)
  expect(mockRemoveHandle).toHaveBeenCalledWith('html:///test/file.txt')
})

test('remove - directory', async () => {
  const removeEntry = jest.fn()
  mockGetHandle.mockImplementation(async (uri) => {
    switch (uri) {
      case '/test':
        return {
          removeEntry,
        }
      case '/test/folder':
        return {
          kind: FileHandleType.Directory,
        }
      default:
        return undefined
    }
  })
  mockRemoveHandle.mockImplementation(() => {})
  await FileSystemHtml.remove('/test/folder')
  expect(removeEntry).toHaveBeenCalledTimes(1)
  expect(removeEntry).toHaveBeenCalledWith('folder', { recursive: true })
  expect(mockRemoveHandle).toHaveBeenCalledTimes(1)
  expect(mockRemoveHandle).toHaveBeenCalledWith('/test/folder')
})

test('remove - error', async () => {
  const removeEntry = jest.fn(() => {
    throw new TypeError('x is not a function')
  })
  mockGetHandle.mockImplementation(async (uri) => {
    switch (uri) {
      case '/test':
        return {
          removeEntry,
        }
      case '/test/file.txt':
        return {
          kind: FileHandleType.File,
        }
      default:
        return undefined
    }
  })
  await expect(FileSystemHtml.remove('/test/file.txt')).rejects.toThrow(new Error('Failed to remove: TypeError: x is not a function'))
})

test.each(['denied', 'prompt'] as const)('directory enumeration retains %s permission behavior', async (permission) => {
  const handle = {} as FileSystemDirectoryHandle
  mockGetChildHandles.mockRejectedValue(new NotAllowedError())
  mockQueryPermission.mockResolvedValue(permission)
  mockRequestPermission.mockResolvedValue('denied')
  await expect(FileSystemHtml.getChildHandles(handle)).resolves.toEqual([])
  expect(mockRequestPermission).toHaveBeenCalledTimes(permission === 'prompt' ? 1 : 0)
})
