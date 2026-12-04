import { usePageContext } from './usePageContext.js'

/**
 * The page's data, returned by its `+data` hook. It updates on client navigation.
 *
 * https://vike.dev/useData
 */
export function useData<Data = unknown>(): Data {
  return usePageContext().data as Data
}
