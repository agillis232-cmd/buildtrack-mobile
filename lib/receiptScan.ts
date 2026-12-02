// What the receipt scanner read, handed to the Add expense screen.
// It used to travel in the screen's address, which crashed the app on long receipts:
// a "%" (tax rates, discounts) made the address impossible to decode.

export type ScannedReceipt = {
  vendor?: string | null
  amount?: number | null
  date?: string | null
  description?: string | null
  lineItems?: { description?: string; qty?: number; unitPrice?: number; amount?: number; materialTag?: string }[] | null
}

let latest: ScannedReceipt | null = null

export function setScannedReceipt(data: ScannedReceipt) {
  latest = data
}

export function peekScannedReceipt(): ScannedReceipt | null {
  return latest
}

/** Older links that still carry the data in the address: read it without ever throwing. */
export function parsePrefillParam(value: unknown): ScannedReceipt | null {
  if (typeof value !== "string" || !value) return null
  for (const text of [value, (() => { try { return decodeURIComponent(value) } catch { return "" } })()]) {
    try {
      const parsed = JSON.parse(text)
      if (parsed && typeof parsed === "object") return parsed
    } catch {}
  }
  return null
}
