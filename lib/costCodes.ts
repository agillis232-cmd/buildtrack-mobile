import { useEffect, useState } from "react"
import { loadCached } from "@/lib/cache"

// The company's cost codes, expense categories and which code each category maps to.
// Saved on the phone so the pickers work with no signal.

export type CostCode = { id: string; parentId: string | null; code: string; name: string }
export type ExpenseCategory = { id: string; name: string; color: string | null }
export type CostCodeData = {
  codes: CostCode[]
  categories: ExpenseCategory[]
  categoryMap: Record<string, { costCodeId: string | null; costType: string }>
}

const EMPTY: CostCodeData = { codes: [], categories: [], categoryMap: {} }

export function useCostCodes(token: string | null) {
  const [data, setData] = useState<CostCodeData>(EMPTY)
  const [loaded, setLoaded] = useState(false)
  useEffect(() => {
    if (!token) return
    let alive = true
    loadCached("/api/mobile/cost-codes", token, d => {
      if (!alive || !d || !Array.isArray(d.codes)) return
      setData({ codes: d.codes, categories: d.categories || [], categoryMap: d.categoryMap || {} })
      setLoaded(true)
    }).catch(() => { if (alive) setLoaded(true) })
    return () => { alive = false }
  }, [token])
  return { ...data, loaded }
}

/** "06 10 00 Rough Carpentry", or "" when there's no code. */
export function codeLabel(codes: CostCode[], id: string | null | undefined) {
  const c = id ? codes.find(x => x.id === id) : undefined
  return c ? `${c.code} ${c.name}` : ""
}
