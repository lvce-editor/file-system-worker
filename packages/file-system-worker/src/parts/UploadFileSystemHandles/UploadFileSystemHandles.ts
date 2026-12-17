import * as FileHandleType from '../FileHandleType/FileHandleType.ts'
import * as PersistentFileHandle from '../PersistentFileHandle/PersistentFileHandle.ts'
import * as RendererProcess from '../RendererProcess/RendererProcess.ts'
import * as UploadFileSystemHandle from '../UploadFileSystemHandle/UploadFileSystemHandle.ts'

const uploadHandles = async (fileSystemHandles: readonly FileSystemHandle[], pathSeparator: string, root: string): Promise<void> => {
  for (const fileSystemHandle of fileSystemHandles) {
    await UploadFileSystemHandle.uploadHandle(fileSystemHandle, pathSeparator, root, uploadHandles)
  }
}

export const uploadFileSystemHandles = async (
  root: string,
  pathSeparator: string,
  fileSystemHandles: readonly FileSystemHandle[],
): Promise<boolean> => {
  if (fileSystemHandles.length === 1) {
    const file = fileSystemHandles[0]
    const { kind, name } = file
    if (kind === FileHandleType.Directory) {
      await PersistentFileHandle.addHandle(`html:///${name}`, file as FileSystemDirectoryHandle)
      await RendererProcess.invoke('Workspace.setPath', `html:///${name}`)
      return true
    }
  }
  await uploadHandles(fileSystemHandles, pathSeparator, root)
  return false
}
