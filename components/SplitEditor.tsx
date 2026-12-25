import { useEffect, useState } from "react"
import { View, Text, Pressable, Modal, TextInput, ScrollView, ActivityIndicator, StyleSheet } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { Ionicons } from "@expo/vector-icons"
import { API_URL } from "@/lib/api"
import { colors, radius, type } from "@/lib/theme"
import { codeLabel, type CostCode } from "@/lib/costCodes"
import { CostCodePicker } from "@/components/CostCodePicker"

// Splitting a receipt or bill across cost codes on the phone: by receipt line (scanned receipts) or by amount.

export type SplitRow = { costCodeId: string | null; amount: string; description: string }
type Detail = {
  kind: "expense" | "invoice"; id: string; who: string; title: string; amount: number; costCodeId: string | null; costType: string | null
  lines: { id: string; description: string; qty: number; unitPrice: number; amount: number; costCodeId: string | null }[]
  splits: { id: string; costCodeId: string | null; costType: string; amount: number; description: string | null }[]
}

const money = (n: number) => `${n < 0 ? "-" : ""}$${Math.abs(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

/** Amount rows: a code, an amount and a note each. Used when saving a new receipt and in the split sheet. */
export function SplitRowsEditor({ codes, rows, onChange, total, noun = "receipt" }: { codes: CostCode[]; rows: SplitRow[]; onChange: (rows: SplitRow[]) => void; total: number; noun?: string }) {
  const sum = rows.reduce((s, r) => s + (Number(r.amount) || 0), 0)
  const left = Math.round((total - sum) * 100) / 100
  const set = (i: number, patch: Partial<SplitRow>) => onChange(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)))
  return (
    <View style={{ gap: 12 }}>
      {rows.map((r, i) => (
        <View key={i} style={styles.splitRow}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <Text style={styles.rowTitle}>Part {i + 1}</Text>
            {rows.length > 1 && (
              <Pressable onPress={() => onChange(rows.filter((_, j) => j !== i))} hitSlop={10} accessibilityRole="button" accessibilityLabel={`Remove part ${i + 1}`}>
                <Ionicons name="close-circle" size={20} color={colors.chevron} />
              </Pressable>
            )}
          </View>
          <CostCodePicker codes={codes} value={r.costCodeId} onChange={id => set(i, { costCodeId: id })} />
          <View style={{ flexDirection: "row", gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Amount</Text>
              <TextInput value={r.amount} onChangeText={v => set(i, { amount: v })} keyboardType="decimal-pad" placeholder="0.00" placeholderTextColor={colors.chevron} style={styles.input} />
            </View>
            <View style={{ flex: 1.4 }}>
              <Text style={styles.label}>Note</Text>
              <TextInput value={r.description} onChangeText={v => set(i, { description: v })} placeholder="What it was for" placeholderTextColor={colors.chevron} style={styles.input} />
            </View>
          </View>
        </View>
      ))}
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Pressable onPress={() => onChange([...rows, { costCodeId: null, amount: left > 0 ? String(left) : "", description: "" }])} accessibilityRole="button" style={({ pressed }) => [styles.addBtn, pressed && { opacity: 0.6 }]}>
          <Ionicons name="add" size={18} color={colors.tint} /><Text style={styles.addText}>Add a part</Text>
        </Pressable>
        <Text style={[type.footnote, left < -0.005 && { color: colors.danger, fontWeight: "600" }]}>
          {left < -0.005 ? `${money(-left)} more than the ${noun}` : left > 0.005 ? `${money(left)} not split` : "Fully split"}
        </Text>
      </View>
    </View>
  )
}

/** A cost code for each scanned receipt line, with what each code adds up to (tax shared out in proportion). */
export function LineCodesEditor({ codes, lines, value, onChange, total }: {
  codes: CostCode[]; lines: { key: string; description: string; amount: number }[]; value: Record<string, string | null>; onChange: (v: Record<string, string | null>) => void; total: number
}) {
  const lineTotal = lines.reduce((s, l) => s + (l.amount || 0), 0)
  const factor = lineTotal > 0 && total > 0 ? total / lineTotal : 1
  const byCode = new Map<string, number>()
  for (const l of lines) { const c = value[l.key]; if (c) byCode.set(c, (byCode.get(c) || 0) + l.amount * factor) }
  return (
    <View style={{ gap: 12 }}>
      {lines.map(l => (
        <View key={l.key} style={styles.splitRow}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
            <Text style={[type.subhead, { color: colors.text, flex: 1 }]} numberOfLines={2}>{l.description || "Line"}</Text>
            <Text style={[type.subhead, { color: colors.text, fontWeight: "600" }]}>{money(l.amount)}</Text>
          </View>
          <CostCodePicker codes={codes} value={value[l.key] ?? null} onChange={id => onChange({ ...value, [l.key]: id })} label="Cost code for this line" />
        </View>
      ))}
      {byCode.size > 0 && (
        <View style={styles.summary}>
          {[...byCode.entries()].map(([c, v]) => (
            <View key={c} style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
              <Text style={[type.footnote, { flex: 1, color: colors.text }]} numberOfLines={1}>{codeLabel(codes, c)}</Text>
              <Text style={[type.footnote, { color: colors.text, fontWeight: "600" }]}>{money(v)}</Text>
            </View>
          ))}
          {Math.abs(factor - 1) > 0.001 && <Text style={type.caption}>Includes tax and fees ({money(total - lineTotal)}) shared out by line.</Text>}
          {lines.some(l => !value[l.key]) && <Text style={type.caption}>Lines without a code stay on the receipt&apos;s own code.</Text>}
        </View>
      )}
    </View>
  )
}

/** Full-screen sheet to split an existing receipt or bill. */
export function SplitSheet({ visible, projectId, kind, id, token, codes, onClose, onSaved }: {
  visible: boolean; projectId: string; kind: "expense" | "invoice"; id: string | null; token: string | null; codes: CostCode[]; onClose: () => void; onSaved: () => void
}) {
  const insets = useSafeAreaInsets()
  const [d, setD] = useState<Detail | null>(null)
  const [mode, setMode] = useState<"lines" | "amount">("amount")
  const [rows, setRows] = useState<SplitRow[]>([])
  const [lineCodes, setLineCodes] = useState<Record<string, string | null>>({})
  const [err, setErr] = useState("")
  const [saving, setSaving] = useState(false)
  const noun = kind === "expense" ? "receipt" : "bill"

  useEffect(() => {
    if (!visible || !id || !token) return
    setD(null); setErr("")
    fetch(`${API_URL}/api/mobile/projects/${projectId}/splits?kind=${kind}&id=${id}`, { headers: { Authorization: `Bearer ${token}` } })
      .then(async r => { const x = await r.json(); if (!r.ok) throw new Error(x.error || "Could not load"); return x as Detail })
      .then(x => {
        setD(x)
        setRows(x.splits.length
          ? x.splits.map(s => ({ costCodeId: s.costCodeId, amount: String(s.amount), description: s.description || "" }))
          : [{ costCodeId: x.costCodeId, amount: String(x.amount), description: "" }, { costCodeId: null, amount: "", description: "" }])
        setLineCodes(Object.fromEntries(x.lines.map(l => [l.id, l.costCodeId])))
        setMode(x.lines.length ? "lines" : "amount")
      })
      .catch(e => setErr(e instanceof Error ? e.message : "No connection"))
  }, [visible, id, token, projectId, kind])

  async function save(payload: Record<string, unknown>) {
    if (!d) return
    setSaving(true); setErr("")
    try {
      const r = await fetch(`${API_URL}/api/mobile/projects/${projectId}/splits`, {
        method: "PUT", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ kind, id: d.id, ...payload }),
      })
      const x = await r.json()
      if (!r.ok) throw new Error(x.error || "Could not save")
      onSaved()
    } catch (e) { setErr(e instanceof Error ? e.message : "No connection") }
    setSaving(false)
  }

  const left = d ? Math.round((d.amount - rows.reduce((s, r) => s + (Number(r.amount) || 0), 0)) * 100) / 100 : 0
  const anyLineCode = Object.values(lineCodes).some(Boolean)
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 12 }]}>
        <View style={styles.header}>
          <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button"><Text style={styles.cancel}>Cancel</Text></Pressable>
          <Text style={type.headline}>Split {noun}</Text>
          <View style={{ width: 54 }} />
        </View>
        {!d ? (
          <View style={{ padding: 30, alignItems: "center" }}>{err ? <Text style={[type.subhead, { color: colors.danger }]}>{err}</Text> : <ActivityIndicator color={colors.tint} />}</View>
        ) : (
          <>
            <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }} keyboardShouldPersistTaps="handled">
              <View>
                <Text style={type.title2}>{d.who}</Text>
                <Text style={type.subhead}>{d.title} · {money(d.amount)}</Text>
                <Text style={[type.caption, { marginTop: 4 }]}>Whatever isn&apos;t split keeps the {noun}&apos;s own code: {codeLabel(codes, d.costCodeId) || "none yet"}.</Text>
              </View>
              {d.lines.length > 0 && (
                <View style={styles.segment}>
                  {(["lines", "amount"] as const).map(k => (
                    <Pressable key={k} onPress={() => setMode(k)} style={[styles.segmentBtn, mode === k && styles.segmentOn]} accessibilityRole="button" accessibilityState={{ selected: mode === k }}>
                      <Text style={[styles.segmentText, mode === k && { fontWeight: "600" }]}>{k === "lines" ? `By line (${d.lines.length})` : "By amount"}</Text>
                    </Pressable>
                  ))}
                </View>
              )}
              {mode === "lines" && d.lines.length > 0
                ? <LineCodesEditor codes={codes} lines={d.lines.map(l => ({ key: l.id, description: l.description, amount: l.amount }))} value={lineCodes} onChange={setLineCodes} total={d.amount} />
                : <SplitRowsEditor codes={codes} rows={rows} onChange={setRows} total={d.amount} noun={noun} />}
              {!!err && <Text style={[type.footnote, { color: colors.danger }]}>{err}</Text>}
              {d.splits.length > 0 && (
                <Pressable onPress={() => save({ splits: [] })} disabled={saving} style={({ pressed }) => [{ alignSelf: "center", padding: 8 }, pressed && { opacity: 0.6 }]} accessibilityRole="button">
                  <Text style={{ color: colors.danger, fontWeight: "600" }}>Remove the split</Text>
                </Pressable>
              )}
            </ScrollView>
            <View style={{ paddingHorizontal: 16 }}>
              <Pressable
                onPress={() => mode === "lines" && d.lines.length ? save({ byLines: d.lines.map(l => ({ lineItemId: l.id, costCodeId: lineCodes[l.id] || null })) }) : save({ splits: rows.filter(r => Number(r.amount)).map(r => ({ costCodeId: r.costCodeId, amount: Number(r.amount), description: r.description })) })}
                disabled={saving || (mode === "lines" && d.lines.length ? !anyLineCode : left < -0.005)}
                style={({ pressed }) => [styles.save, (pressed || saving || (mode === "lines" && d.lines.length ? !anyLineCode : left < -0.005)) && { opacity: 0.5 }]}
                accessibilityRole="button"
              >
                {saving ? <ActivityIndicator color="white" /> : <Text style={styles.saveText}>Save split</Text>}
              </Pressable>
            </View>
          </>
        )}
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingTop: 18, paddingBottom: 8 },
  cancel: { fontSize: 17, color: colors.tint },
  splitRow: { backgroundColor: colors.card, borderRadius: 14, padding: 14, gap: 10 },
  rowTitle: { fontSize: 13, fontWeight: "700", color: colors.textSecondary },
  label: { fontSize: 13, fontWeight: "600", color: colors.text, marginBottom: 6 },
  input: { backgroundColor: colors.fillSubtle, borderRadius: 10, padding: 12, fontSize: 15, color: colors.text },
  addBtn: { flexDirection: "row", alignItems: "center", gap: 4, paddingVertical: 6 },
  addText: { color: colors.tint, fontWeight: "600", fontSize: 15 },
  summary: { backgroundColor: colors.fill, borderRadius: 12, padding: 12, gap: 4 },
  segment: { height: 36, borderRadius: 10, backgroundColor: colors.fill, padding: 2, flexDirection: "row" },
  segmentBtn: { flex: 1, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  segmentOn: { backgroundColor: colors.card },
  segmentText: { fontSize: 14, color: colors.text },
  save: { backgroundColor: colors.charcoal, borderRadius: radius.control, padding: 16, alignItems: "center" },
  saveText: { color: "white", fontSize: 16, fontWeight: "700" },
})
