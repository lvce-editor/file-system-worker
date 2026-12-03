export interface Dirent {
  readonly name: string
  readonly type: number
}

export interface FileSystemHandler {
  readonly createFile: (uri: string) => Promise<void>
  readonly exists: (uri: string) => Promise<boolean>
  readonly getRealPath: (path: string) => Promise<string>
  readonly mkdir: (uri: string) => Promise<void>
  readonly readDirWithFileTypes: (uri: string) => Promise<readonly Dirent[]>
  readonly readFile: (uri: string) => Promise<string>
  readonly readFileAsBlob: (uri: string) => Promise<Blob>
  readonly readJson: (uri: string) => Promise<unknown>
  readonly remove: (uri: string) => Promise<void>
  readonly rename: (oldUri: string, newUri: string) => Promise<void>
  readonly stat: (dirent: string) => Promise<unknown>
  readonly writeFile: (uri: string, content: string) => Promise<void>
}
