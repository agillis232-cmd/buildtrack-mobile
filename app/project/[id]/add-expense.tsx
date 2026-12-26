import { useLocalSearchParams, useRouter } from "expo-router"
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, Alert, ActivityIndicator } from "react-native"
import { useState, useEffect } from "react"
import { useAuth } from "@/lib/auth"
import { API_URL } from "@/lib/api"
import { Ionicons } from "@expo/vector-icons"
import { toDateKey } from "@/lib/dates"
import { colors } from "@/lib/theme"
import { CircleButton } from "@/components/ui"
import { peekScannedReceipt, parsePrefillParam, type ScannedReceipt } from "@/lib/receiptScan"
import { useCostCodes } from "@/lib/costCodes"
import { CostCodePicker } from "@/components/CostCodePicker"
import { SplitRowsEditor, LineCodesEditor, type SplitRow } from "@/components/SplitEditor"

export default function AddExpenseScreen() {
  const { id, prefill, scanned } = useLocalSearchParams()
  const { token } = useAuth()
  const router = useRouter()
  const [prefillData] = useState<ScannedReceipt>(() => (scanned ? peekScannedReceipt() : null) || parsePrefillParam(prefill) || {})

  const [vendor, setVendor] = useState(prefillData.vendor || "")
  const [description, setDescription] = useState(prefillData.description || "")
  const [amount, setAmount] = useState(prefillData.amount?.toString() || "")
  const [date, setDate] = useState(prefillData.date || toDateKey(new Date()))
  // Categories, cost codes and the category -> code map (saved on the phone for no-signal use).
  const { codes, categories, categoryMap } = useCostCodes(token)
  const [categoryId, setCategoryId] = useState("")
  const [showCategories, setShowCategories] = useState(false)
  const [costCodeId, setCostCodeId] = useState<string | null>(null)
  // Once someone picks a code themselves, changing the category stops suggesting one.
  const [codeTouched, setCodeTouched] = useState(false)
  const [saving, setSaving] = useState(false)
  // Splitting across cost codes while saving: by the scanned lines, or by amounts.
  const scannedLines = (prefillData.lineItems || []).filter(l => (Number(l.amount) || 0) !== 0 || l.description)
  const [splitMode, setSplitMode] = useState<"none" | "lines" | "amount">("none")
  const [lineCodes, setLineCodes] = useState<Record<string, string | null>>({})
  const [splitRows, setSplitRows] = useState<SplitRow[]>([])
  function startSplit() {
    setSplitMode(scannedLines.length ? "lines" : "amount")
    setSplitRows([{ costCodeId, amount: amount || "", description: "" }, { costCodeId: null, amount: "", description: "" }])
  }

  useEffect(() => {
    if (!categoryId && categories.length) chooseCategory(categories[0].id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categories])

  function chooseCategory(id: string) {
    setCategoryId(id)
    if (!codeTouched) setCostCodeId(categoryMap[id]?.costCodeId || null)
  }

  async function save() {
    if (!vendor || !amount) {
      Alert.alert("Error", "Vendor and amount are required")
      return
    }
    setSaving(true)
    try {
      const res = await fetch(`${API_URL}/api/mobile/projects/${id}/expenses`, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${token}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          vendor, description, amount: parseFloat(amount), date, categoryId: categoryId || undefined,
          costCodeId, costType: categoryMap[categoryId]?.costType,
          // Lines read off a scanned receipt, so catalog prices can update from them (with their codes when split by line).
          lineItems: scannedLines.length ? scannedLines.map((l, i) => ({ ...l, costCodeId: splitMode === "lines" ? lineCodes[`l${i}`] || null : null })) : undefined,
          splitByLines: splitMode === "lines" || undefined,
          splits: splitMode === "amount" ? splitRows.filter(r => Number(r.amount)).map(r => ({ costCodeId: r.costCodeId, amount: Number(r.amount), description: r.description })) : undefined,
        })
      })
      if (res.ok) {
        const data = await res.json().catch(() => ({}))
        if (data.splitError) Alert.alert("Saved, but not split", `${data.splitError}. Open the receipt to split it.`)
        // The server found the same receipt already logged: ask before leaving.
        if (data.duplicate && data.expense?.id) {
          askAboutDuplicate(data.expense.id, data.duplicate.message)
          return
        }
        router.back()
      } else {
        Alert.alert("Error", "Could not save expense")
      }
    } catch (e) {
      Alert.alert("Error", "Connection error")
    }
    setSaving(false)
  }

  function askAboutDuplicate(expenseId: string, message: string) {
    const url = `${API_URL}/api/mobile/projects/${id}/expenses/${expenseId}`
    const headers = { "Authorization": `Bearer ${token}`, "Content-Type": "application/json" }
    Alert.alert(
      "Possible duplicate receipt",
      `${message || "This receipt looks like one already logged."} Remove the one you just added, or keep both if it was a separate purchase.`,
      [
        { text: "Keep both", onPress: async () => {
          await fetch(url, { method: "PATCH", headers, body: JSON.stringify({ notDuplicate: true }) }).catch(() => {})
          setSaving(false); router.back()
        } },
        { text: "Remove it", style: "destructive", onPress: async () => {
          const r = await fetch(url, { method: "DELETE", headers }).catch(() => null)
          setSaving(false)
          if (r?.ok) router.back()
          else Alert.alert("Error", "Could not remove it. Delete it from the expenses list.")
        } },
      ],
      { cancelable: false }
    )
  }

  const selectedCategory = categories.find(c => c.id === categoryId)

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        {/* Header */}
        <View style={styles.headerBanner}>
          <CircleButton icon="chevron-back" label="Back" onPress={() => router.back()} />
          <Text style={styles.headerTitle}>Add expense</Text>
        </View>

        {/* Form */}
        <View style={styles.card}>
          <View style={styles.field}>
            <Text style={styles.label}>Vendor *</Text>
            <TextInput
              value={vendor}
              onChangeText={setVendor}
              placeholder="e.g. Home Depot"
              placeholderTextColor="#999"
              style={styles.input}
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Description</Text>
            <TextInput
              value={description}
              onChangeText={setDescription}
              placeholder="e.g. Lumber for framing"
              placeholderTextColor="#999"
              style={styles.input}
            />
          </View>

          <View style={styles.row}>
            <View style={[styles.field, { flex: 1 }]}>
              <Text style={styles.label}>Amount *</Text>
              <TextInput
                value={amount}
                onChangeText={setAmount}
                placeholder="0.00"
                placeholderTextColor="#999"
                keyboardType="decimal-pad"
                style={[styles.input, { fontSize: 20, fontWeight: "700" }]}
              />
            </View>
            <View style={[styles.field, { flex: 1 }]}>
              <Text style={styles.label}>Date</Text>
              <TextInput
                value={date}
                onChangeText={setDate}
                placeholder="YYYY-MM-DD"
                placeholderTextColor="#999"
                style={styles.input}
              />
            </View>
          </View>

          {/* Category picker */}
          <View style={styles.field}>
            <Text style={styles.label}>Category</Text>
            <TouchableOpacity
              onPress={() => setShowCategories(!showCategories)}
              style={[styles.input, { flexDirection: "row", alignItems: "center", justifyContent: "space-between" }]}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                {selectedCategory && (
                  <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: selectedCategory.color || "#6B7280" }} />
                )}
                <Text style={{ fontSize: 14, color: selectedCategory ? "#1C1F26" : "#999" }}>
                  {selectedCategory?.name || "Select category"}
                </Text>
              </View>
              <Ionicons name={showCategories ? "chevron-up" : "chevron-down"} size={16} color="#999" />
            </TouchableOpacity>

            {showCategories && (
              <View style={styles.categoryList}>
                {categories.map(cat => (
                  <TouchableOpacity
                    key={cat.id}
                    onPress={() => { chooseCategory(cat.id); setShowCategories(false) }}
                    style={[styles.categoryItem, categoryId === cat.id && styles.categoryItemSelected]}
                  >
                    <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: cat.color || "#6B7280" }} />
                    <Text style={[styles.categoryItemText, categoryId === cat.id && { color: colors.tint, fontWeight: "700" }]}>
                      {cat.name}
                    </Text>
                    {categoryId === cat.id && <Ionicons name="checkmark" size={16} color={colors.tint} />}
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </View>
        </View>

        {codes.length > 0 && (
          <View style={[styles.card, { marginTop: 0 }]}>
            <CostCodePicker
              codes={codes}
              value={costCodeId}
              onChange={id => { setCostCodeId(id); setCodeTouched(true) }}
              hint={!codeTouched && costCodeId ? "Suggested from the category. Tap to change." : "Puts this cost on the right line of the job cost report."}
            />
          </View>
        )}

        {codes.length > 0 && (
          <View style={[styles.card, { marginTop: 0 }]}>
            {splitMode === "none" ? (
              <TouchableOpacity onPress={startSplit} style={{ flexDirection: "row", alignItems: "center", gap: 8 }} accessibilityRole="button">
                <Ionicons name="git-branch-outline" size={18} color={colors.tint} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 15, fontWeight: "600", color: colors.tint }}>Split across cost codes</Text>
                  <Text style={{ fontSize: 12, color: colors.textSecondary }}>{scannedLines.length ? `Give each of the ${scannedLines.length} scanned lines its own code` : "When this receipt covers more than one kind of work"}</Text>
                </View>
              </TouchableOpacity>
            ) : (
              <View style={{ gap: 12 }}>
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                  <Text style={styles.label}>Split across cost codes</Text>
                  <TouchableOpacity onPress={() => setSplitMode("none")} accessibilityRole="button"><Text style={{ color: colors.tint, fontWeight: "600" }}>Don&apos;t split</Text></TouchableOpacity>
                </View>
                {scannedLines.length > 0 && (
                  <View style={{ flexDirection: "row", backgroundColor: colors.fill, borderRadius: 10, padding: 2 }}>
                    {(["lines", "amount"] as const).map(k => (
                      <TouchableOpacity key={k} onPress={() => setSplitMode(k)} style={{ flex: 1, paddingVertical: 7, borderRadius: 8, alignItems: "center", backgroundColor: splitMode === k ? "white" : "transparent" }}>
                        <Text style={{ fontSize: 14, fontWeight: splitMode === k ? "600" : "400", color: colors.text }}>{k === "lines" ? "By line" : "By amount"}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
                {splitMode === "lines"
                  ? <LineCodesEditor codes={codes} lines={scannedLines.map((l, i) => ({ key: `l${i}`, description: l.description || "", amount: Number(l.amount) || (Number(l.qty) || 1) * (Number(l.unitPrice) || 0) }))} value={lineCodes} onChange={setLineCodes} total={parseFloat(amount) || 0} />
                  : <SplitRowsEditor codes={codes} rows={splitRows} onChange={setSplitRows} total={parseFloat(amount) || 0} />}
              </View>
            )}
          </View>
        )}

        {/* Save button */}
        <TouchableOpacity onPress={save} disabled={saving} style={[styles.saveBtn, saving && { opacity: 0.6 }]}>
          {saving ? (
            <ActivityIndicator color="white" />
          ) : (
            <Text style={styles.saveBtnText}>Save expense</Text>
          )}
        </TouchableOpacity>
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { paddingBottom: 40 },
  headerBanner: { paddingHorizontal: 16, paddingTop: 60, paddingBottom: 8 },
  headerCircle: { display: "none" },
  backBtn: { marginBottom: 12 },
  headerTitle: { fontSize: 34, lineHeight: 41, fontWeight: "700", color: colors.text, letterSpacing: -0.6 },
  card: {
    backgroundColor: "white", margin: 16, borderRadius: 14, padding: 20,
  },
  field: { marginBottom: 16 },
  label: { fontSize: 13, fontWeight: "600", color: colors.text, marginBottom: 6 },
  input: {
    backgroundColor: colors.fillSubtle, borderRadius: 10, padding: 12, fontSize: 14, color: colors.text,
  },
  row: { flexDirection: "row", gap: 12 },
  categoryList: {
    marginTop: 8, borderRadius: 10,
    backgroundColor: "white", overflow: "hidden", zIndex: 10, position: "relative",
    marginBottom: 60,
  },
  categoryItem: {
    flexDirection: "row", alignItems: "center", gap: 10, padding: 12,
    borderBottomWidth: 1, borderBottomColor: colors.separator,
  },
  categoryItemSelected: { backgroundColor: colors.tintSoft },
  categoryItemText: { flex: 1, fontSize: 14, color: colors.text },
  saveBtn: {
    backgroundColor: colors.charcoal, marginHorizontal: 16, padding: 16,
    borderRadius: 12, alignItems: "center",
  },
  saveBtnText: { color: "white", fontSize: 16, fontWeight: "700" },
})