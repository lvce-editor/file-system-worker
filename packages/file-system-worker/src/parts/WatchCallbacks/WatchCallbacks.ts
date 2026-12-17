import * as RpcRegistry from '@lvce-editor/rpc-registry'

interface WatchCallbackEntry {
  readonly commandId: string
  readonly rpcId: number
  readonly uri: string
}

const watchCallbacks: Record<number, WatchCallbackEntry | undefined> = Object.create(null)

export const registerWatchCallback = (id: number, rpcId: number, commandId: string, uri: string): void => {
  watchCallbacks[id] = {
    commandId,
    rpcId,
    uri,
  }
}

export const executeWatchCallBack = async (id: number): Promise<void> => {
  const entry = watchCallbacks[id]
  if (!entry) {
    throw new Error(`watch callback ${id} not found`)
  }
  const { commandId, rpcId } = entry
  const rpc = RpcRegistry.get(rpcId)
  await rpc.invoke(commandId, id)
}

export const unregisterWatchCallback = (id: number): void => {
  delete watchCallbacks[id]
}

export const getWatchCallbackIdsForUri = (uri: string): readonly number[] => {
  const watchIds: number[] = []
  for (const [id, entry] of Object.entries(watchCallbacks)) {
    if (entry?.uri === uri) {
      watchIds.push(Number(id))
    }
  }
  return watchIds
}
