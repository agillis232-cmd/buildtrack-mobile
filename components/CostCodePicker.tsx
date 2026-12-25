import { useMemo, useState } from "react"
import { View, Text, Pressable, Modal, TextInput, FlatList, StyleSheet } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { Ionicons } from "@expo/vector-icons"
import { colors, radius, type } from "@/lib/theme"
import { codeLabel, type CostCode } from "@/lib/costCodes"

// A field that opens a searchable list of cost codes, grouped by division.
// Divisions can be picked too (for costs that don't need a finer code).

export function CostCodePicker({
  codes, value, onChange, label = "Cost code", hint,
}: {
  codes: CostCode[]
  value: string | null
  onChange: (id: string | null) => void
  label?: string
  /** Small line under the field, e.g. "Suggested from the category". */
  hint?: string
}) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState("")
  const insets = useSafeAreaInsets()

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase()
    const divisions = codes.filter(c => !c.parentId)
    const out: { code: CostCode; division: boolean }[] = []
    for (const d of divisions) {
      const kids = codes.filter(c => c.parentId === d.id)
      const hit = (c: CostCode) => !s || c.code.toLowerCase().includes(s) || c.name.toLowerCase().includes(s)
      const shownKids = kids.filter(k => hit(k) || hit(d))
      if (!hit(d) && !shownKids.length) continue
      out.push({ code: d, division: true })
      for (const k of shownKids) out.push({ code: k, division: false })
    }
    return out
  }, [codes, q])

  const pick = (id: string | null) => { onChange(id); setOpen(false); setQ("") }
  const text = codeLabel(codes, value)

  return (
    <View>
      <Text style={styles.label}>{label}</Text>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${text || "none"}. Change`}
        style={({ pressed }) => [styles.field, pressed && { opacity: 0.7 }]}
      >
        <Text style={[styles.fieldText, !text && { color: colors.chevron }]} numberOfLines={1}>{text || "No cost code"}</Text>
        <Ionicons name="chevron-down" size={16} color={colors.chevron} />
      </Pressable>
      {!!hint && <Text style={styles.hint}>{hint}</Text>}

      <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setOpen(false)}>
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 8 }]}>
          <View style={styles.sheetHeader}>
            <Text style={type.headline}>{label}</Text>
            <Pressable onPress={() => setOpen(false)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close">
              <Text style={styles.done}>Done</Text>
            </Pressable>
          </View>
          <View style={styles.search}>
            <Ionicons name="search" size={16} color={colors.chevron} />
            <TextInput
              value={q} onChangeText={setQ} placeholder="Search code or name" placeholderTextColor={colors.chevron}
              style={styles.searchInput} autoCorrect={false} clearButtonMode="while-editing"
            />
          </View>
          <FlatList
            data={rows}
            keyExtractor={r => r.code.id}
            keyboardShouldPersistTaps="handled"
            ListHeaderComponent={!q ? (
              <Pressable onPress={() => pick(null)} style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}>
                <Text style={[styles.rowText, { color: colors.textSecondary }]}>No cost code</Text>
                {!value && <Ionicons name="checkmark" size={18} color={colors.tint} />}
              </Pressable>
            ) : null}
            ListEmptyComponent={<Text style={[type.subhead, { padding: 20, textAlign: "center" }]}>No codes match “{q}”</Text>}
            renderItem={({ item }) => (
              <Pressable onPress={() => pick(item.code.id)} style={({ pressed }) => [styles.row, item.division && styles.divisionRow, pressed && styles.rowPressed]}>
                <Text style={[styles.rowCode, item.division && { fontWeight: "700", color: colors.text }]}>{item.code.code}</Text>
                <Text style={[styles.rowText, item.division && { fontWeight: "700" }]} numberOfLines={2}>{item.code.name}</Text>
                {value === item.code.id && <Ionicons name="checkmark" size={18} color={colors.tint} />}
              </Pressable>
            )}
          />
        </View>
      </Modal>
    </View>
  )
}

const styles = StyleSheet.create({
  label: { fontSize: 13, fontWeight: "600", color: colors.text, marginBottom: 6 },
  field: { backgroundColor: colors.fillSubtle, borderRadius: 10, padding: 12, flexDirection: "row", alignItems: "center", gap: 8 },
  fieldText: { flex: 1, fontSize: 14, color: colors.text },
  hint: { fontSize: 12, color: colors.textSecondary, marginTop: 4 },
  sheet: { flex: 1, backgroundColor: colors.background },
  sheetHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingTop: 18, paddingBottom: 10 },
  done: { fontSize: 17, fontWeight: "600", color: colors.tint },
  search: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: colors.fill, borderRadius: radius.control, marginHorizontal: 16, marginBottom: 8, paddingHorizontal: 12 },
  searchInput: { flex: 1, paddingVertical: 10, fontSize: 16, color: colors.text },
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: colors.card, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.separator },
  divisionRow: { backgroundColor: colors.fillSubtle },
  rowPressed: { backgroundColor: colors.tintSoft },
  rowCode: { width: 72, fontSize: 13, color: colors.textSecondary },
  rowText: { flex: 1, fontSize: 15, color: colors.text },
})
