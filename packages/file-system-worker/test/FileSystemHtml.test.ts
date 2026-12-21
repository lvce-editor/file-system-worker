import { beforeEach, expect, jest, test } from '@jest/globals'
import { DirentType } from '@lvce-editor/constants'
import * as FileHandlePermissionType from '../src/parts/FileHandlePermissionType/FileHandlePermissionType.ts'
import * as FileHandleType from '../src/parts/FileHandleType/FileHandleType.ts'
import { FileNotFoundError } from '../src/parts/FileNotFoundError/FileNotFoundError.ts'

beforeEach(() => {
  jest.resetAllMocks()
})

const mockGetChildHandles = jest.fn<(handle: object) => Promise<readonly Readonly<Pick<FileSystemHandle, 'kind' | 'name'>>[]>>()
const mockGetFileHandle = jest.fn<(handle: object, name: string, options?: Readonly<FileSystemGetFileOptions>) => Promise<object>>()
const mockQueryPermission = jest.fn<() => Promise<PermissionState>>()
const mockRequestPermission = jest.fn<() => Promise<PermissionState>>()
const mockGetHandle = jest.fn<(uri: string) => Promise<object | undefined>>()
const mockAddHandle = jest.fn<(uri: string, handle: object) => Promise<void>>()
const mockRemoveHandle = jest.fn<(uri: string) => Promise<void>>()

jest.unstable_mockModule('../src/parts/FileSystemDirectoryHandle/FileSystemDirectoryHandle.ts', () => ({
  getChildHandles: mockGetChildHandles,
  getFileHandle: mockGetFileHandle,
}))

jest.unstable_mockModule('../src/parts/FileSystemHandlePermission/FileSystemHandlePermission.ts', () => ({
  queryPermission: mockQueryPermission,
  requestPermission: mockRequestPermission,
}))

jest.unstable_mockModule('../src/parts/PersistentFileHandle/PersistentFileHandle.ts', () => ({
  addHandle: mockAddHandle,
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

  expect(await FileSystemHtml.readDirWithFileTypes('html:///test-folder')).toStrictEqual([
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
  expect(await FileSystemHtml.readDirWithFileTypes('test-folder')).toStrictEqual([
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
  await expect(FileSystemHtml.readDirWithFileTypes('test-folder')).rejects.toThrow(
    new Error('failed to read directory: TypeError: x is not a function'),
  )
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
  expect(await FileSystemHtml.readDirWithFileTypes('test-folder')).toStrictEqual([])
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
    expect(handle).toStrictEqual({})
    expect(name).toBe('new-file.txt')
    expect(options).toStrictEqual({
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
  mockRemoveHandle.mockImplementation(async () => {})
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
  mockRemoveHandle.mockImplementation(async () => {})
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
  await expect(FileSystemHtml.getChildHandles(handle)).resolves.toStrictEqual([])
  expect(mockRequestPermission).toHaveBeenCalledTimes(permission === 'prompt' ? 1 : 0)
})
const createDirectory = (name: string): Readonly<Record<string, unknown>> => ({
  kind: FileHandleType.Directory,
  name,
})

const createWritableFile = (name: string, writes: Readonly<Pick<string[], 'push'>>): Readonly<Record<string, unknown>> => ({
  createWritable: async (): Promise<{ close: () => Promise<void>; write: (content: string | Blob) => Promise<void> }> => ({
    close: async (): Promise<void> => {},
    write: async (content: string | Blob): Promise<void> => {
      writes.push(typeof content === 'string' ? content : await content.text())
    },
  }),
  kind: FileHandleType.File,
  name,
})

test('rename - file uses native move when available', async () => {
  const move = jest.fn<(parent: object, name: string) => Promise<void>>(async () => {})
  const fileHandle = { kind: FileHandleType.File, move, name: 'a.txt' }
  const newParent = createDirectory('other')
  mockGetHandle.mockImplementation(async (uri) => {
    switch (uri) {
      case 'html:///dir':
        return createDirectory('dir')
      case 'html:///dir/a.txt':
        return fileHandle
      case 'html:///other':
        return newParent
      default:
        return undefined
    }
  })
  await FileSystemHtml.rename('html:///dir/a.txt', 'html:///other/b.txt')
  expect(move).toHaveBeenCalledWith(newParent, 'b.txt')
  expect(mockRemoveHandle).toHaveBeenCalledWith('html:///dir/a.txt')
  expect(mockAddHandle).toHaveBeenCalledWith('html:///other/b.txt', fileHandle)
})

test('rename - finds an uncached source through its parent directory', async () => {
  const move = jest.fn<(parent: object, name: string) => Promise<void>>(async () => {})
  const fileHandle = { kind: FileHandleType.File, move, name: 'a.txt' }
  const parent = createDirectory('dir')
  const newParent = createDirectory('other')
  mockGetHandle.mockImplementation(async (uri) => {
    switch (uri) {
      case 'html:///dir':
        return parent
      case 'html:///other':
        return newParent
      default:
        return undefined
    }
  })
  mockGetChildHandles.mockImplementation(async (handle) => (handle === parent ? [fileHandle] : []))
  await FileSystemHtml.rename('html:///dir/a.txt', 'html:///other/b.txt')
  expect(move).toHaveBeenCalledWith(newParent, 'b.txt')
  expect(mockAddHandle).toHaveBeenCalledWith('html:///other/b.txt', fileHandle)
})

test('rename - uncached source missing from its parent', async () => {
  const parent = createDirectory('dir')
  mockGetHandle.mockImplementation(async (uri) => (uri === 'html:///dir' ? parent : undefined))
  mockGetChildHandles.mockImplementation(async () => [])
  await expect(FileSystemHtml.rename('html:///dir/missing.txt', 'html:///dir/renamed.txt')).rejects.toThrow(
    new FileNotFoundError('html:///dir/missing.txt'),
  )
  expect(mockRemoveHandle).not.toHaveBeenCalled()
})

test('rename - file falls back to copy then remove when move is unavailable', async () => {
  const writes: string[] = []
  const newFile = createWritableFile('b.txt', writes)
  const removeEntry = jest.fn<(name: string, options?: Readonly<FileSystemRemoveOptions>) => Promise<void>>(async () => {})
  const parent = { ...createDirectory('dir'), getFileHandle: jest.fn(async () => newFile), removeEntry }
  const oldFile = {
    getFile: async (): Promise<File> => new File(['hello'], 'a.txt'),
    kind: FileHandleType.File,
    name: 'a.txt',
  }
  mockGetHandle.mockImplementation(async (uri) => {
    switch (uri) {
      case 'html:///dir':
        return parent
      case 'html:///dir/a.txt':
        return oldFile
      default:
        return undefined
    }
  })
  await FileSystemHtml.rename('html:///dir/a.txt', 'html:///dir/b.txt')
  expect(writes).toStrictEqual(['hello'])
  expect(removeEntry).toHaveBeenCalledWith('a.txt', { recursive: false })
  expect(mockRemoveHandle).toHaveBeenCalledWith('html:///dir/a.txt')
  expect(mockAddHandle).toHaveBeenCalledWith('html:///dir/b.txt', newFile)
})

test('rename - directory falls back to recursive copy then removes the old tree', async () => {
  const writes: string[] = []
  const childFile = {
    getFile: async (): Promise<File> => new File(['child'], 'child.txt'),
    kind: FileHandleType.File,
    name: 'child.txt',
  }
  const sourceDirectory = createDirectory('old')
  const newDirectory = {
    ...createDirectory('new'),
    getFileHandle: jest.fn(async (name: string) => createWritableFile(name, writes)),
  }
  const removeEntry = jest.fn<(name: string, options?: Readonly<FileSystemRemoveOptions>) => Promise<void>>(async () => {})
  const parent = {
    ...createDirectory('root'),
    getDirectoryHandle: jest.fn(async () => newDirectory),
    removeEntry,
  }
  mockGetChildHandles.mockImplementation(async (handle) => (handle === sourceDirectory ? [childFile] : []))
  mockGetHandle.mockImplementation(async (uri) => {
    switch (uri) {
      case 'html:///root':
        return parent
      case 'html:///root/old':
        return sourceDirectory
      default:
        return undefined
    }
  })
  await FileSystemHtml.rename('html:///root/old', 'html:///root/new')
  expect(writes).toStrictEqual(['child'])
  expect(removeEntry).toHaveBeenCalledWith('old', { recursive: true })
  expect(mockAddHandle).toHaveBeenCalledWith('html:///root/new', newDirectory)
})

test('rename - missing source', async () => {
  mockGetHandle.mockImplementation(async () => undefined)
  await expect(FileSystemHtml.rename('html:///missing.txt', 'html:///renamed.txt')).rejects.toThrow(new FileNotFoundError('html:///missing.txt'))
  expect(mockRemoveHandle).not.toHaveBeenCalled()
})

test('rename - directory into itself is rejected', async () => {
  mockGetHandle.mockImplementation(async () => createDirectory('dir'))
  await expect(FileSystemHtml.rename('html:///dir', 'html:///dir/child')).rejects.toThrow('Cannot move html:///dir into itself')
  expect(mockRemoveHandle).not.toHaveBeenCalled()
})

test('copy - file', async () => {
  const writes: string[] = []
  const newFile = createWritableFile('copy.txt', writes)
  const sourceFile = {
    getFile: async (): Promise<File> => new File(['content'], 'a.txt'),
    kind: FileHandleType.File,
    name: 'a.txt',
  }
  const parent = { ...createDirectory('dir'), getFileHandle: jest.fn(async () => newFile) }
  mockGetHandle.mockImplementation(async (uri) => {
    switch (uri) {
      case 'html:///dir':
        return parent
      case 'html:///dir/a.txt':
        return sourceFile
      default:
        return undefined
    }
  })
  await FileSystemHtml.copy('html:///dir/a.txt', 'html:///dir/copy.txt')
  expect(writes).toStrictEqual(['content'])
  expect(mockAddHandle).toHaveBeenCalledWith('html:///dir/copy.txt', newFile)
})
