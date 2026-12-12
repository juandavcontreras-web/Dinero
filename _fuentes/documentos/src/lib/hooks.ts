import { useEffect, useState } from 'react'
import { listActivity, listDocs, listTemplates, onDataChange } from './db'
import type { Activity, GeneratedDoc, Template } from './types'

function useLive<T>(load: () => Promise<T>, initial: T): [T, boolean] {
  const [data, setData] = useState<T>(initial)
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    let alive = true
    const run = () =>
      load().then((d) => {
        if (alive) {
          setData(d)
          setLoading(false)
        }
      })
    run()
    const off = onDataChange(run)
    return () => {
      alive = false
      off()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return [data, loading]
}

export const useTemplates = () => useLive<Template[]>(listTemplates, [])
export const useDocs = () => useLive<GeneratedDoc[]>(listDocs, [])
export const useActivity = (limit = 12) => useLive<Activity[]>(() => listActivity(limit), [])
