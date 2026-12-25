import { useCallback, useEffect, useMemo, useState } from "react"
import { View, Text, Pressable, RefreshControl, ActivityIndicator, StyleSheet } from "react-native"
import { useLocalSearchParams, useRouter } from "expo-router"
import { Ionicons } from "@expo/vector-icons"
import { useAuth } from "@/lib/auth"
import { loadCached } from "@/lib/cache"
import { parseDateOnly } from "@/lib/dates"
import { colors, type } from "@/lib/theme"
import { Screen, ScreenHeader, Card, Chip, ProgressBar, SegmentedControl, EmptyState } from "@/components/ui"
import { SplitSheet } from "@/components/SplitEditor"
import { useCostCodes } from "@/lib/costCodes"

// Job cost on the phone: budget vs actual vs forecast by cost code, the costs behind each line,
// and subcontracts. Same numbers as the web job cost page.

type CostType = "material" | "labor" | "equipment" | "sub" | "other"
type Line = {
  key: string; lineId: string | null; costCodeId: string | null; code: string | null; description: string
  revised: number; budgetHours: number; actual: number; actualHours: number; committed: number; open: number
  etc: number; projected: number; variance: number; pctUsed: number | null; status: "ok" | "warn" | "over"
}
type Row = { kind: "expense" | "esplit" | "invoice" | "split" | "time"; id: string; parentId?: string; date: string | null; who: string; description: string; amount: number; hours?: number; costType: CostType; costCodeId: string | null; lineKey?: string }
type Commitment = { id: string; name: string; trade: string; code: string | null; contract: number; billed: number; open: number; overBilled: number }
type Data = {
  project: { name: string; budgetStatus: "none" | "draft" | "approved" }
  lines: Line[]; rows: Row[]; commitments: Commitment[]
  totals: { revised: number; actual: number; open: number; projected: number; variance: number; changes: number; original: number }
  warnPct: number; contractValue: number; projectedProfit: number
}

const STATUS = {
  ok: { color: "#16A34A", label: "On track" },
  warn: { color: "#D97706", label: "Watch" },
  over: { color: "#DC2626", label: "Over" },
}
const KIND = { expense: "Receipt", esplit: "Receipt (split)", invoice: "Bill", split: "Bill (split)", time: "Time" }
const money = (n: number) => {
  const v = n || 0
  if (Math.abs(v) < 0.5) return "$0"
  const s = Math.abs(v).toLocaleString("en-US", { maximumFractionDigits: 0 })
  return v < 0 ? `-$${s}` : `$${s}`
}
const short = (n: number) => {
  const a = Math.abs(n || 0), sign = n < 0 ? "-" : ""
  return a >= 1_000_000 ? `${sign}$${(a / 1_000_000).toFixed(1)}M` : a >= 10_000 ? `${sign}$${Math.round(a / 1000)}k` : money(n)
}

export default function JobCostScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { token } = useAuth()
  const router = useRouter()
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState("")
  const [refreshing, setRefreshing] = useState(false)
  const [tab, setTab] = useState<"lines" | "subs">("lines")
  const [open, setOpen] = useState<string | null>(null)
  const { codes } = useCostCodes(token)
  const [splitting, setSplitting] = useState<{ kind: "expense" | "invoice"; id: string } | null>(null)

  const load = useCallback(async () => {
    try {
      await loadCached(`/api/mobile/projects/${id}/job-cost`, token, d => {
        if (d?.lines) { setData(d); setError("") } else setError(d?.error || "Could not load job cost")
      })
    } catch { setError(e => e || "No connection") }
    setRefreshing(false)
  }, [id, token])
  useEffect(() => { if (token && id) load() }, [token, id, load])

  const lines = useMemo(() => [...(data?.lines || [])].sort((a, b) => (a.code || "zzzz").localeCompare(b.code || "zzzz")), [data])
  const uncoded = useMemo(() => (data?.rows || []).filter(r => !r.costCodeId), [data])

  if (!data) return (
    <Screen>
      <ScreenHeader title="Job cost" onBack={() => router.back()} />
      {error ? <EmptyState icon="cloud-offline-outline" title={error} subtitle="Pull down to try again." /> : <ActivityIndicator color={colors.tint} style={{ marginTop: 40 }} />}
    </Screen>
  )

  const t = data.totals
  const margin = data.contractValue ? (data.projectedProfit / data.contractValue) * 100 : null
  const over = data.lines.filter(l => l.lineId && l.status === "over").length
  const watch = data.lines.filter(l => l.lineId && l.status === "warn").length
  const noBudget = data.project.budgetStatus === "none"
  const badge = noBudget ? { label: "No budget", tone: "warning" as const } : data.project.budgetStatus === "approved" ? { label: "Budget approved", tone: "success" as const } : { label: "Budget draft", tone: "neutral" as const }

  const tile = (label: string, value: string, sub?: string, color?: string) => (
    <View style={styles.tile}>
      <Text style={styles.tileLabel}>{label}</Text>
      <Text style={[styles.tileValue, color ? { color } : null]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      {!!sub && <Text style={styles.tileSub} numberOfLines={2}>{sub}</Text>}
    </View>
  )

  return (
    <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load() }} tintColor={colors.tint} />}>
      <ScreenHeader title="Job cost" subtitle={data.project.name.trim()} onBack={() => router.back()}>
        <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}><Chip label={badge.label} tone={badge.tone} /></View>
      </ScreenHeader>

      <Card style={styles.tiles}>
        {tile("Revised budget", noBudget ? "-" : short(t.revised))}
        {tile("Actual to date", short(t.actual), t.revised ? `${Math.round((t.actual / t.revised) * 100)}% of budget` : undefined)}
        {tile("Projected cost", noBudget ? "-" : short(t.projected), noBudget ? "Needs a budget" : t.variance < -0.5 ? `${short(-t.variance)} over` : t.variance > 0.5 ? `${short(t.variance)} under` : "On budget", !noBudget && t.variance < -0.5 ? colors.danger : undefined)}
        {tile("Projected profit", noBudget ? "-" : short(data.projectedProfit), noBudget ? undefined : margin === null ? "Set the contract" : `${margin.toFixed(1)}% margin`, noBudget ? undefined : data.projectedProfit < 0 ? colors.danger : colors.success)}
        {tile("Open commitments", short(t.open), `${data.commitments.length} subcontract${data.commitments.length === 1 ? "" : "s"}`)}
        {tile("Lines", `${over} over · ${watch} watch`, undefined, over ? colors.danger : watch ? colors.warning : undefined)}
      </Card>

      {noBudget && (
        <Card style={styles.note}>
          <Ionicons name="information-circle-outline" size={18} color={colors.info} />
          <Text style={[type.footnote, { flex: 1, color: colors.info }]}>No budget yet, so there&apos;s no forecast. Build one on the web: Job cost → Budget.</Text>
        </Card>
      )}
      {uncoded.length > 0 && (
        <Card style={[styles.note, { backgroundColor: colors.warningSoft }]}>
          <Ionicons name="pricetag-outline" size={18} color={colors.warning} />
          <Text style={[type.footnote, { flex: 1, color: colors.warning }]}>
            {uncoded.length} cost{uncoded.length === 1 ? "" : "s"} ({money(uncoded.reduce((s, r) => s + r.amount, 0))}) have no cost code. Tap a receipt under Expenses to give it one.
          </Text>
        </Card>
      )}

      <SegmentedControl options={[{ key: "lines", label: `Lines (${lines.length})` }, { key: "subs", label: `Subcontracts (${data.commitments.length})` }]} value={tab} onChange={setTab} />

      {tab === "lines" ? (
        lines.length === 0 ? <EmptyState icon="stats-chart-outline" title="Nothing yet" subtitle="Budget lines and costs show up here." /> : lines.map(l => {
          const s = STATUS[l.status]
          const pct = l.pctUsed === null ? (l.actual + l.open > 0 ? 100 : 0) : l.pctUsed
          const isOpen = open === l.key
          const rows = isOpen ? data.rows.filter(r => r.lineKey === l.key) : []
          return (
            <Card key={l.key} style={[styles.line, { borderLeftColor: l.lineId ? s.color : colors.chevron }]}>
              <Pressable onPress={() => setOpen(isOpen ? null : l.key)} accessibilityRole="button" accessibilityHint="Shows the costs on this line" style={({ pressed }) => pressed && { opacity: 0.7 }}>
                <View style={styles.lineTop}>
                  <View style={{ flex: 1 }}>
                    {!!l.code && <Text style={type.caption}>{l.code}</Text>}
                    <Text style={type.headline} numberOfLines={2}>{l.description}</Text>
                  </View>
                  <View style={{ alignItems: "flex-end" }}>
                    <Text style={[styles.lineStatus, { color: l.lineId ? s.color : colors.warning }]}>{l.lineId ? s.label : "No budget"}</Text>
                    <Ionicons name={isOpen ? "chevron-up" : "chevron-down"} size={16} color={colors.chevron} />
                  </View>
                </View>
                <View style={{ marginVertical: 8 }}>
                  <ProgressBar percent={pct} height={6} color={l.status === "over" ? "#DC2626" : l.status === "warn" ? "#D97706" : "#16A34A"} />
                </View>
                <View style={styles.lineNums}>
                  <Text style={type.footnote}>{money(l.actual)}{l.lineId ? ` of ${money(l.revised)}` : " spent"}{l.open > 0.5 ? ` · ${money(l.open)} open` : ""}</Text>
                  {l.lineId ? <Text style={[type.footnote, { fontWeight: "600", color: l.variance < -0.5 ? colors.danger : colors.textSecondary }]}>{l.variance < -0.5 ? `${money(-l.variance)} over` : `${money(l.variance)} left`}</Text> : null}
                </View>
                {(l.budgetHours > 0 || l.actualHours > 0) && <Text style={type.caption}>{Math.round(l.actualHours * 10) / 10} of {Math.round(l.budgetHours * 10) / 10} labor hours</Text>}
              </Pressable>
              {isOpen && (
                <View style={styles.costs}>
                  {rows.length === 0 ? <Text style={type.footnote}>No costs on this line yet.</Text> : rows.slice(0, 25).map(r => (
                    <Pressable key={`${r.kind}-${r.id}`} style={({ pressed }) => [styles.costRow, pressed && r.kind !== "time" && { opacity: 0.6 }]}
                      disabled={r.kind === "time" || !codes.length}
                      onPress={() => setSplitting({ kind: r.kind === "expense" || r.kind === "esplit" ? "expense" : "invoice", id: r.parentId || r.id })}
                      accessibilityRole="button" accessibilityHint="Split it across cost codes">
                      <View style={{ flex: 1 }}>
                        <Text style={type.subhead} numberOfLines={1}>{r.who || KIND[r.kind]}</Text>
                        <Text style={type.caption} numberOfLines={1}>{KIND[r.kind]}{r.date ? ` · ${parseDateOnly(r.date).toLocaleDateString("en-US", { month: "short", day: "numeric" })}` : ""}{r.hours ? ` · ${r.hours}h` : ""}{r.description ? ` · ${r.description}` : ""}</Text>
                      </View>
                      <Text style={[type.subhead, { fontWeight: "600", color: colors.text }]}>{money(r.amount)}</Text>
                      {r.kind !== "time" && codes.length > 0 && <Ionicons name="git-branch-outline" size={15} color={colors.chevron} />}
                    </Pressable>
                  ))}
                  {rows.length > 25 && <Text style={[type.caption, { marginTop: 6 }]}>+ {rows.length - 25} more on the web report</Text>}
                </View>
              )}
            </Card>
          )
        })
      ) : (
        data.commitments.length === 0 ? <EmptyState icon="people-outline" title="No subcontracts" subtitle="Subcontractors assigned to this project show up here." /> : data.commitments.map(c => (
          <Card key={c.id} style={styles.sub}>
            <View style={styles.lineTop}>
              <View style={{ flex: 1 }}>
                <Text style={type.headline} numberOfLines={1}>{c.name}</Text>
                <Text style={type.caption}>{[c.trade, c.code].filter(Boolean).join(" · ")}</Text>
              </View>
              {c.overBilled > 0.5 && <Chip label={`${money(c.overBilled)} over contract`} tone="danger" />}
            </View>
            <View style={{ marginVertical: 8 }}>
              <ProgressBar percent={c.contract > 0 ? ((c.billed + c.overBilled) / c.contract) * 100 : c.billed + c.overBilled > 0 ? 100 : 0} height={6} color={c.overBilled > 0.5 ? "#DC2626" : colors.accent} />
            </View>
            <View style={styles.lineNums}>
              <Text style={type.footnote}>Billed {money(c.billed + c.overBilled)} of {money(c.contract)}</Text>
              <Text style={type.footnote}>{money(c.open)} open</Text>
            </View>
          </Card>
        ))
      )}
      <Text style={[type.caption, { textAlign: "center", marginTop: 4 }]}>Projected = actual + open subcontracts + what&apos;s left of each budget line. Tap a receipt or bill to split it across cost codes.</Text>
      <SplitSheet
        visible={!!splitting} projectId={String(id)} kind={splitting?.kind || "expense"} id={splitting?.id || null} token={token} codes={codes}
        onClose={() => setSplitting(null)} onSaved={() => { setSplitting(null); load() }}
      />
    </Screen>
  )
}

const styles = StyleSheet.create({
  tiles: { flexDirection: "row", flexWrap: "wrap", padding: 8 },
  tile: { width: "50%", padding: 8 },
  tileLabel: { fontSize: 12, fontWeight: "600", color: colors.textSecondary, textTransform: "uppercase", letterSpacing: 0.3 },
  tileValue: { fontSize: 22, fontWeight: "700", color: colors.text, marginTop: 2 },
  tileSub: { fontSize: 12, color: colors.textSecondary },
  note: { flexDirection: "row", gap: 8, alignItems: "flex-start", padding: 12, backgroundColor: colors.infoSoft },
  line: { padding: 14, borderLeftWidth: 4 },
  lineTop: { flexDirection: "row", gap: 8, alignItems: "flex-start" },
  lineStatus: { fontSize: 12, fontWeight: "700", marginBottom: 2 },
  lineNums: { flexDirection: "row", justifyContent: "space-between", gap: 8 },
  costs: { marginTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator, paddingTop: 6 },
  costRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 6 },
  sub: { padding: 14 },
})
