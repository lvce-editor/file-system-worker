import type { HtmlHandle } from '../HtmlHandle/HtmlHandle.ts'

// Native IDB events expose a generic result that may itself be mutable.
// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
const requestToPromise = <T>(request: Readonly<IDBRequest<T>>): Promise<T> => {
  return new Promise((resolve, reject) => {
    request.addEventListener('success', (): void => resolve(request.result), { once: true })
    request.addEventListener('error', (): void => reject(request.error || new Error('IndexedDB request failed')), { once: true })
  })
}

const state: { databasePromise?: Promise<IDBDatabase> } = {}
const getDatabase = (): Promise<IDBDatabase> => {
  state.databasePromise ||= ((): Promise<IDBDatabase> => {
    // Keep the renderer's database and store names so existing workspaces restore.
    const request = indexedDB.open('handle', 1)
    request.onupgradeneeded = (): void => {
      const database = request.result
      if (!database.objectStoreNames.contains('file-handles-store')) {
        database.createObjectStore('file-handles-store')
      }
    }
    return requestToPromise(request)
  })()
  return state.databasePromise
}

export const addHandle = async (uri: string, handle: Readonly<HtmlHandle>): Promise<void> => {
  const database = await getDatabase()
  await requestToPromise(database.transaction('file-handles-store', 'readwrite').objectStore('file-handles-store').put(handle, uri))
}

export const getHandle = async (uri: string): Promise<HtmlHandle | undefined> => {
  const database = await getDatabase()
  return requestToPromise(database.transaction('file-handles-store').objectStore('file-handles-store').get(uri))
}

// Native IDB transactions are mutable host objects; the wrapper only attaches listeners.
// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
const transactionToPromise = (transaction: Readonly<IDBTransaction>): Promise<void> => {
  return new Promise((resolve, reject) => {
    transaction.addEventListener('complete', (): void => resolve(), { once: true })
    transaction.addEventListener('error', (): void => reject(transaction.error || new Error('IndexedDB transaction failed')), { once: true })
    transaction.addEventListener('abort', (): void => reject(transaction.error || new Error('IndexedDB transaction aborted')), { once: true })
  })
}

// Removes the entry for uri and every entry beneath it, so a later restore cannot
// resolve a removed or renamed path to a stale native handle.
export const removeHandle = async (uri: string): Promise<void> => {
  const database = await getDatabase()
  const transaction = database.transaction('file-handles-store', 'readwrite')
  const store = transaction.objectStore('file-handles-store')
  store.delete(uri)
  // Keys beneath uri start with `${uri}/`; '0' is the next character after '/'.
  store.delete(IDBKeyRange.bound(`${uri}/`, `${uri}0`, false, true))
  await transactionToPromise(transaction)
}
