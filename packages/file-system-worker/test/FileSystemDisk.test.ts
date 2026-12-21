import { beforeEach, expect, jest, test } from '@jest/globals'
import { createMockRpc } from '@lvce-editor/rpc'
import { ExtensionHost, RendererWorker } from '@lvce-editor/rpc-registry'
import { FileSystemProcess } from '@lvce-editor/rpc-registry'
import * as FileSystemDisk from '../src/parts/FileSystemDisk/FileSystemDisk.js'

const mockInvoke = jest.fn<(method: string, ...args: readonly unknown[]) => Promise<unknown>>()
const mockExtensionHostInvoke = jest.fn<(method: string, ...args: readonly unknown[]) => Promise<unknown>>()
const mockRendererWorkerInvoke = jest.fn<(method: string, ...args: readonly unknown[]) => Promise<unknown>>()

const createMockFileSystemRpcs = (): {
  mockRpc: ReturnType<typeof createMockRpc>
  mockExtensionHostRpc: ReturnType<typeof createMockRpc>
  mockRendererWorkerRpc: ReturnType<typeof createMockRpc>
} => {
  const mockRpc = createMockRpc({
    commandMap: {
      'FileSystem.copy': async (oldUri: string, newUri: string) => mockInvoke('FileSystem.copy', oldUri, newUri),
      'FileSystem.getDirectoryVersion': async (uri: string) => mockInvoke('FileSystem.getDirectoryVersion', uri),
      'FileSystem.getFileHash': async (uri: string) => mockInvoke('FileSystem.getFileHash', uri),
      'FileSystem.getFileHashes': async (uris: readonly string[]) => mockInvoke('FileSystem.getFileHashes', uris),
      'FileSystem.getFileSize': async (uri: string) => mockInvoke('FileSystem.getFileSize', uri),
      'FileSystem.getRealPath': async (path: string) => mockInvoke('FileSystem.getRealPath', path),
      'FileSystem.isReadonly': async (uri: string) => mockInvoke('FileSystem.isReadonly', uri),
      'FileSystem.mkdir': async (uri: string) => mockInvoke('FileSystem.mkdir', uri),
      'FileSystem.readDirWithFileTypes': async (uri: string) => mockInvoke('FileSystem.readDirWithFileTypes', uri),
      'FileSystem.readFile': async (uri: string) => mockInvoke('FileSystem.readFile', uri),
      'FileSystem.readJson': async (uri: string) => mockInvoke('FileSystem.readJson', uri),
      'FileSystem.remove': async (uri: string) => mockInvoke('FileSystem.remove', uri),
      'FileSystem.rename': async (oldUri: string, newUri: string) => mockInvoke('FileSystem.rename', oldUri, newUri),
      'FileSystem.stat': async (uri: string) => mockInvoke('FileSystem.stat', uri),
      'FileSystem.writeBuffer': async (uri: string, bytes: Uint8Array) => mockInvoke('FileSystem.writeBuffer', uri, bytes),
      'FileSystem.writeFile': async (uri: string, content: string) => mockInvoke('FileSystem.writeFile', uri, content),
    },
  })
  const mockExtensionHostRpc = createMockRpc({
    commandMap: {
      'FileSystemMemory.readFile': async (uri: string) => mockExtensionHostInvoke('FileSystemMemory.readFile', uri),
    },
  })
  const mockRendererWorkerRpc = createMockRpc({
    commandMap: {
      'FileSystem.exists': async (uri: string) => mockRendererWorkerInvoke('FileSystem.exists', uri),
      'FileSystem.getBlob': async (uri: string) => mockRendererWorkerInvoke('FileSystem.getBlob', uri),
      'FileSystem.readDirWithFileTypes': async (uri: string) => mockRendererWorkerInvoke('FileSystem.readDirWithFileTypes', uri),
      'FileSystem.readFile': async (uri: string) => mockRendererWorkerInvoke('FileSystem.readFile', uri),
      'FileSystem.remove': async (uri: string) => mockRendererWorkerInvoke('FileSystem.remove', uri),
      'FileSystem.writeFile': async (uri: string, content: string, encoding?: string, refreshWorkspaceViews?: boolean) =>
        mockRendererWorkerInvoke('FileSystem.writeFile', uri, content, encoding, refreshWorkspaceViews),
      'Layout.handleWorkspaceRefresh': async (changes: unknown) => mockRendererWorkerInvoke('Layout.handleWorkspaceRefresh', changes),
    },
  })
  FileSystemProcess.set(mockRpc)
  ExtensionHost.set(mockExtensionHostRpc)
  RendererWorker.set(mockRendererWorkerRpc)
  return { mockExtensionHostRpc, mockRendererWorkerRpc, mockRpc }
}

beforeEach(() => {
  jest.resetAllMocks()
  mockInvoke.mockReset()
  mockExtensionHostInvoke.mockReset()
  mockRendererWorkerInvoke.mockReset()
})

test('remove', async () => {
  const { mockRpc } = createMockFileSystemRpcs()
  mockInvoke.mockImplementation(async (method: string) => {
    if (method === 'FileSystem.remove') {
      return
    }
    throw new Error(`unexpected method ${method}`)
  })
  await FileSystemDisk.remove('/test/path')
  expect(mockRpc.invocations).toStrictEqual([['FileSystem.remove', '/test/path']])
})

test.each(['remote-ssh://user@host/workspace/file.ts'])('remove routes provider uri %s to renderer worker', async (uri) => {
  const { mockRendererWorkerRpc } = createMockFileSystemRpcs()
  mockRendererWorkerInvoke.mockResolvedValue(undefined)

  await FileSystemDisk.remove(uri)

  expect(mockRendererWorkerRpc.invocations).toStrictEqual([['FileSystem.remove', uri]])
})

test('readFile', async () => {
  const { mockRpc } = createMockFileSystemRpcs()
  mockInvoke.mockImplementation(async (method: string) => {
    if (method === 'FileSystem.readFile') {
      return 'file content'
    }
    throw new Error(`unexpected method ${method}`)
  })
  const content = await FileSystemDisk.readFile('/test/path')
  expect(content).toBe('file content')
  expect(mockRpc.invocations).toStrictEqual([['FileSystem.readFile', '/test/path']])
})

test('readFile routes fetch uri to renderer worker', async () => {
  const { mockRendererWorkerRpc } = createMockFileSystemRpcs()
  mockRendererWorkerInvoke.mockResolvedValue('file content')

  const content = await FileSystemDisk.readFile('fetch:///workspace/file.ts')

  expect(content).toBe('file content')
  expect(mockRendererWorkerRpc.invocations).toStrictEqual([['FileSystem.readFile', 'fetch:///workspace/file.ts']])
})

test('exists routes fetch uri to renderer worker', async () => {
  const { mockRendererWorkerRpc } = createMockFileSystemRpcs()
  mockRendererWorkerInvoke.mockResolvedValue(true)

  const exists = await FileSystemDisk.exists('fetch:///workspace/file.ts')

  expect(exists).toBe(true)
  expect(mockRendererWorkerRpc.invocations).toStrictEqual([['FileSystem.exists', 'fetch:///workspace/file.ts']])
})

test.each([
  'remote-ssh://simon@host:2222/workspace/node_modules/eslint/package.json',
  'remote-ssh://simon@host:2222/workspace/node_modules',
  'remote-server://host:3000/workspace/node_modules/package/index.d.ts',
  'custom-provider://host/workspace/encoded%20path/file.ts',
])('exists checks provider uri %s without probing the local filesystem', async (uri) => {
  const { mockRendererWorkerRpc, mockRpc } = createMockFileSystemRpcs()
  for (const expected of [true, false]) {
    mockRendererWorkerInvoke.mockResolvedValueOnce(expected)
    expect(await FileSystemDisk.exists(uri)).toBe(expected)
  }
  expect(mockRendererWorkerRpc.invocations).toStrictEqual([
    ['FileSystem.exists', uri],
    ['FileSystem.exists', uri],
  ])
  expect(mockRpc.invocations).toStrictEqual([])
})

test('getFileHash', async () => {
  const { mockRpc } = createMockFileSystemRpcs()
  mockInvoke.mockImplementation(async (method: string) => {
    if (method === 'FileSystem.getFileHash') {
      return 'test-hash'
    }
    throw new Error(`unexpected method ${method}`)
  })

  const hash = await FileSystemDisk.getFileHash('/test/path')

  expect(hash).toBe('test-hash')
  expect(mockRpc.invocations).toStrictEqual([['FileSystem.getFileHash', '/test/path']])
})

test('getFileHashes', async () => {
  const { mockRpc } = createMockFileSystemRpcs()
  const uris = ['file:///first.js', 'file:///missing.js', 'file:///second.js']
  mockInvoke.mockImplementation(async (method: string) => {
    if (method === 'FileSystem.getFileHashes') {
      return ['first-hash', null, 'second-hash']
    }
    throw new Error(`unexpected method ${method}`)
  })

  const hashes = await FileSystemDisk.getFileHashes(uris)

  expect(hashes).toStrictEqual(['first-hash', null, 'second-hash'])
  expect(mockRpc.invocations).toStrictEqual([['FileSystem.getFileHashes', uris]])
})

test('readDirWithFileTypes', async () => {
  const { mockRpc } = createMockFileSystemRpcs()
  mockInvoke.mockImplementation(async (method: string) => {
    if (method === 'FileSystem.readDirWithFileTypes') {
      return [{ name: 'file1' }, { name: 'file2' }]
    }
    throw new Error(`unexpected method ${method}`)
  })
  const files = await FileSystemDisk.readDirWithFileTypes('/test/path')
  expect(files).toStrictEqual([{ name: 'file1' }, { name: 'file2' }])
  expect(mockRpc.invocations).toStrictEqual([['FileSystem.readDirWithFileTypes', '/test/path']])
})

test('readDirWithFileTypes routes fetch uri to renderer worker', async () => {
  const { mockRendererWorkerRpc } = createMockFileSystemRpcs()
  mockRendererWorkerInvoke.mockResolvedValue([{ name: 'file.ts' }])

  const files = await FileSystemDisk.readDirWithFileTypes('fetch:///workspace')

  expect(files).toStrictEqual([{ name: 'file.ts' }])
  expect(mockRendererWorkerRpc.invocations).toStrictEqual([['FileSystem.readDirWithFileTypes', 'fetch:///workspace']])
})

test('isReadonly', async () => {
  const { mockRpc } = createMockFileSystemRpcs()
  mockInvoke.mockImplementation(async (method: string) => {
    if (method === 'FileSystem.isReadonly') {
      return true
    }
    throw new Error(`unexpected method ${method}`)
  })
  const isReadonly = await FileSystemDisk.isReadonly('file:///test/path')
  expect(isReadonly).toBe(true)
  expect(mockRpc.invocations).toStrictEqual([['FileSystem.isReadonly', 'file:///test/path']])
})

test('readJson', async () => {
  const { mockRpc } = createMockFileSystemRpcs()
  mockInvoke.mockImplementation(async (method: string) => {
    if (method === 'FileSystem.readJson') {
      return { key: 'value' }
    }
    throw new Error(`unexpected method ${method}`)
  })
  const json = await FileSystemDisk.readJson('/test/path')
  expect(json).toStrictEqual({ key: 'value' })
  expect(mockRpc.invocations).toStrictEqual([['FileSystem.readJson', '/test/path']])
})

test('getRealPath', async () => {
  const { mockRpc } = createMockFileSystemRpcs()
  mockInvoke.mockImplementation(async (method: string) => {
    if (method === 'FileSystem.getRealPath') {
      return '/real/path'
    }
    throw new Error(`unexpected method ${method}`)
  })
  const path = await FileSystemDisk.getRealPath('/test/path')
  expect(path).toBe('/real/path')
  expect(mockRpc.invocations).toStrictEqual([['FileSystem.getRealPath', '/test/path']])
})

test('getFileSize', async () => {
  const { mockRpc } = createMockFileSystemRpcs()
  mockInvoke.mockImplementation(async (method: string) => {
    if (method === 'FileSystem.getFileSize') {
      return 1024
    }
    throw new Error(`unexpected method ${method}`)
  })
  const size = await FileSystemDisk.getFileSize('file:///test/path')
  expect(size).toBe(1024)
  expect(mockRpc.invocations).toStrictEqual([['FileSystem.getFileSize', 'file:///test/path']])
})

test.each(['https://example.com/file.txt', 'memfs://file.txt'])('getFileSize rejects unsupported uri %s', async (uri) => {
  createMockFileSystemRpcs()

  await expect(FileSystemDisk.getFileSize(uri)).rejects.toThrow(`File size is not supported for ${uri}`)
})

test('stat', async () => {
  const { mockRpc } = createMockFileSystemRpcs()
  mockInvoke.mockImplementation(async (method: string) => {
    if (method === 'FileSystem.stat') {
      return { size: 100 }
    }
    throw new Error(`unexpected method ${method}`)
  })
  const stats = await FileSystemDisk.stat('/test/path')
  expect(stats).toStrictEqual({ size: 100 })
  expect(mockRpc.invocations).toStrictEqual([['FileSystem.stat', '/test/path']])
})

test('createFile', async () => {
  const { mockRpc } = createMockFileSystemRpcs()
  mockInvoke.mockImplementation(async (method: string) => {
    if (method === 'FileSystem.writeFile') {
      return
    }
    throw new Error(`unexpected method ${method}`)
  })
  await FileSystemDisk.createFile('/test/path')
  expect(mockRpc.invocations).toStrictEqual([['FileSystem.writeFile', '/test/path', '']])
})

test('writeFile', async () => {
  const { mockRpc } = createMockFileSystemRpcs()
  mockInvoke.mockImplementation(async (method: string) => {
    if (method === 'FileSystem.writeFile') {
      return
    }
    throw new Error(`unexpected method ${method}`)
  })
  await FileSystemDisk.writeFile('/test/path', 'content')
  expect(mockRpc.invocations).toStrictEqual([['FileSystem.writeFile', '/test/path', 'content']])
})

test.each(['remote-ssh://user@host/workspace/file.ts'])('writeFile routes provider uri %s to renderer worker', async (uri) => {
  const { mockRendererWorkerRpc } = createMockFileSystemRpcs()
  mockRendererWorkerInvoke.mockResolvedValue(undefined)

  await FileSystemDisk.writeFile(uri, 'content')

  expect(mockRendererWorkerRpc.invocations).toStrictEqual([
    ['FileSystem.writeFile', uri, 'content', 'utf8', false],
    ['Layout.handleWorkspaceRefresh', { changed: [uri] }],
  ])
})

test('writeFile resolves provider writes without waiting for the workspace refresh', async () => {
  const { mockRendererWorkerRpc } = createMockFileSystemRpcs()
  const uri = 'remote-ssh://user@host/workspace/data.csv'
  mockRendererWorkerInvoke.mockImplementation(async (method: string) => {
    if (method === 'FileSystem.writeFile') {
      return
    }
    if (method === 'Layout.handleWorkspaceRefresh') {
      // The refresh is queued behind the save that is writing this file.
      return new Promise(() => {})
    }
    throw new Error(`unexpected method ${method}`)
  })

  await FileSystemDisk.writeFile(uri, 'a,b\n1,2\n')

  expect(mockRendererWorkerRpc.invocations).toStrictEqual([
    ['FileSystem.writeFile', uri, 'a,b\n1,2\n', 'utf8', false],
    ['Layout.handleWorkspaceRefresh', { changed: [uri] }],
  ])
})

test('writeFile ignores provider workspace refresh failures after a successful write', async () => {
  createMockFileSystemRpcs()
  mockRendererWorkerInvoke.mockImplementation(async (method: string) => {
    if (method === 'Layout.handleWorkspaceRefresh') {
      throw new Error('refresh failed')
    }
  })

  await expect(FileSystemDisk.writeFile('remote-ssh://user@host/workspace/data.csv', 'content')).resolves.toBeUndefined()
})

test('writeFile propagates provider write failures', async () => {
  const { mockRendererWorkerRpc } = createMockFileSystemRpcs()
  mockRendererWorkerInvoke.mockRejectedValue(new Error('Permission denied'))

  await expect(FileSystemDisk.writeFile('remote-ssh://user@host/workspace/data.csv', 'content')).rejects.toThrow('Permission denied')
  expect(mockRendererWorkerRpc.invocations).toStrictEqual([
    ['FileSystem.writeFile', 'remote-ssh://user@host/workspace/data.csv', 'content', 'utf8', false],
  ])
})

test('writeBlob', async () => {
  const { mockRpc } = createMockFileSystemRpcs()
  const blob = new Blob(['abc'])
  mockInvoke.mockImplementation(async (method: string) => {
    if (method === 'FileSystem.writeBuffer') {
      return
    }
    throw new Error(`unexpected method ${method}`)
  })
  await FileSystemDisk.writeBlob('file:///test/path', blob)
  expect(mockRpc.invocations).toStrictEqual([['FileSystem.writeBuffer', 'file:///test/path', new Uint8Array([97, 98, 99])]])
})

test('readFileAsBlob routes memfs uri to FileSystemMemory', async () => {
  const { mockExtensionHostRpc } = createMockFileSystemRpcs()
  await FileSystemDisk.writeFile('memfs:///workspace/left.svg', '<svg xmlns="http://www.w3.org/2000/svg"></svg>')

  const blob = await FileSystemDisk.readFileAsBlob('memfs:///workspace/left.svg')

  expect(blob.type).toBe('image/svg+xml')
  await expect(blob.text()).resolves.toBe('<svg xmlns="http://www.w3.org/2000/svg"></svg>')
  expect(mockExtensionHostRpc.invocations).toStrictEqual([])
})

test('mkdir', async () => {
  const { mockRpc } = createMockFileSystemRpcs()
  mockInvoke.mockImplementation(async (method: string) => {
    if (method === 'FileSystem.mkdir') {
      return
    }
    throw new Error(`unexpected method ${method}`)
  })
  await FileSystemDisk.mkdir('/test/path')
  expect(mockRpc.invocations).toStrictEqual([['FileSystem.mkdir', '/test/path']])
})

test('rename', async () => {
  const { mockRpc } = createMockFileSystemRpcs()
  mockInvoke.mockImplementation(async (method: string) => {
    if (method === 'FileSystem.rename') {
      return
    }
    throw new Error(`unexpected method ${method}`)
  })
  await FileSystemDisk.rename('/old/path', '/new/path')
  expect(mockRpc.invocations).toStrictEqual([['FileSystem.rename', '/old/path', '/new/path']])
})

test('copy', async () => {
  const { mockRpc } = createMockFileSystemRpcs()
  mockInvoke.mockImplementation(async (method: string) => {
    if (method === 'FileSystem.copy') {
      return
    }
    throw new Error(`unexpected method ${method}`)
  })
  await FileSystemDisk.copy('/old/path', '/new/path')
  expect(mockRpc.invocations).toStrictEqual([['FileSystem.copy', '/old/path', '/new/path']])
})

test('rename - html uris are handled by the html file system, not the disk process', async () => {
  const { mockRpc } = createMockFileSystemRpcs()
  await expect(FileSystemDisk.rename('html:///old.txt', 'html:///new.txt')).rejects.toThrow('Failed to rename')
  expect(mockRpc.invocations).toStrictEqual([])
})

test('copy - html uris are handled by the html file system, not the disk process', async () => {
  const { mockRpc } = createMockFileSystemRpcs()
  await expect(FileSystemDisk.copy('html:///old.txt', 'html:///new.txt')).rejects.toThrow('Failed to copy')
  expect(mockRpc.invocations).toStrictEqual([])
})

test.each([
  ['rename', 'html:///old.txt', '/new.txt'],
  ['copy', '/old.txt', 'html:///new.txt'],
])('%s - mixing html and disk uris is rejected', async (operation, oldUri, newUri) => {
  const { mockRpc } = createMockFileSystemRpcs()
  const invoke = operation === 'rename' ? FileSystemDisk.rename : FileSystemDisk.copy
  await expect(invoke(oldUri, newUri)).rejects.toThrow(`Cross-filesystem ${operation} is not supported`)
  expect(mockRpc.invocations).toStrictEqual([])
})

test.each(['remote-ssh://user@host:2222/work/encoded%20path/dictionary.gz', 'remote-test://other-host/file.bin'])(
  'readFileAsBlob preserves provider binary content and URI: %s',
  async (uri) => {
    const { mockRendererWorkerRpc, mockRpc } = createMockFileSystemRpcs()
    const bytes = new Uint8Array([31, 139, 0, 128, 255, 195, 40])
    mockRendererWorkerInvoke.mockResolvedValue(new Blob([bytes]))
    const blob = await FileSystemDisk.readFileAsBlob(uri)
    expect(new Uint8Array(await blob.arrayBuffer())).toStrictEqual(bytes)
    expect(mockRendererWorkerRpc.invocations).toStrictEqual([['FileSystem.getBlob', uri]])
    expect(mockRpc.invocations).toStrictEqual([])
  },
)

test('readFileAsBlob propagates Remote SSH provider failures', async () => {
  createMockFileSystemRpcs()
  mockRendererWorkerInvoke.mockRejectedValue(new Error('Remote file not found'))
  await expect(FileSystemDisk.readFileAsBlob('remote-ssh://host/missing.gz')).rejects.toThrow('Remote file not found')
})

test('exists checks memory storage without forwarding to the renderer', async () => {
  const { mockRendererWorkerRpc, mockRpc } = createMockFileSystemRpcs()
  const uri = 'memfs:///workspace/exists-regression.txt'
  await FileSystemDisk.writeFile(uri, 'content')

  expect(await FileSystemDisk.exists(uri)).toBe(true)
  expect(await FileSystemDisk.exists('memfs:///workspace/missing-regression.txt')).toBe(false)
  expect(mockRendererWorkerRpc.invocations).toStrictEqual([])
  expect(mockRpc.invocations).toStrictEqual([])
})

test('directory versions reach the connected filesystem without reading directory entries', async () => {
  createMockFileSystemRpcs()
  mockInvoke.mockResolvedValue('connection:version')
  await expect(FileSystemDisk.getDirectoryVersion('file:///workspace')).resolves.toBe('connection:version')
  expect(mockInvoke).toHaveBeenCalledWith('FileSystem.getDirectoryVersion', 'file:///workspace')
  expect(mockInvoke).toHaveBeenCalledTimes(1)
})

test('memory and web providers do not use disk directory validators', async () => {
  await expect(FileSystemDisk.getDirectoryVersion('memfs:///workspace')).resolves.toBeNull()
  await expect(FileSystemDisk.getDirectoryVersion('https://host/workspace')).resolves.toBeNull()
  expect(mockInvoke).not.toHaveBeenCalled()
})
