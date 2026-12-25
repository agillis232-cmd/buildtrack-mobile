import { useLocalSearchParams, useRouter } from "expo-router"
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, Alert, TextInput, Modal } from "react-native"
import { useEffect, useState } from "react"
import { useAuth } from "@/lib/auth"
import { API_URL } from "@/lib/api"
import * as ImagePicker from "expo-image-picker"
import { parseDateOnly, dateKeyOf } from "@/lib/dates"
import { colors } from "@/lib/theme"
import { CircleButton } from "@/components/ui"
import { setScannedReceipt } from "@/lib/receiptScan"
import { useCostCodes } from "@/lib/costCodes"
import { CostCodePicker } from "@/components/CostCodePicker"
import { SplitSheet } from "@/components/SplitEditor"

export default function ExpensesScreen() {
  const { id } = useLocalSearchParams()
  const { token } = useAuth()
  const router = useRouter()
  const [expenses, setExpenses] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [scanning, setScanning] = useState(false)
  const [editingExpense, setEditingExpense] = useState<any>(null)
  const [saving, setSaving] = useState(false)

  const [vendor, setVendor] = useState("")
  const [description, setDescription] = useState("")
  const [amount, setAmount] = useState("")
  const [date, setDate] = useState("")
  const [costCodeId, setCostCodeId] = useState<string | null>(null)
  const { codes } = useCostCodes(token)
  const [splitting, setSplitting] = useState<string | null>(null)

  useEffect(() => {
    if (token && id) loadExpenses()
  }, [token, id])

  async function loadExpenses() {
    try {
      const res = await fetch(`${API_URL}/api/mobile/projects/${id}/expenses`, {
        headers: { "Authorization": `Bearer ${token}` }
      })
      const data = await res.json()
      setExpenses(data.expenses || [])
    } catch (e) {
      console.log("Error loading expenses:", e)
    }
    setLoading(false)
  }

  async function scanReceipt() {
    const permission = await ImagePicker.requestCameraPermissionsAsync()
    if (!permission.granted) {
      Alert.alert("Permission needed", "Camera access is required to scan receipts")
      return
    }
    // Lower quality keeps full-page receipts small enough to upload (detail is still plenty to read).
    const result = await ImagePicker.launchCameraAsync({ base64: true, quality: 0.5 })
    if (result.canceled) return

    setScanning(true)
    try {
      const res = await fetch(`${API_URL}/api/mobile/scan-receipt`, {
        method: "POST",
        headers: { "Authorization": `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ image: result.assets[0].base64, projectId: id })
      })
      const data = await res.json()
      if (data.expense) {
        setScannedReceipt(data.expense)
        router.push(`/project/${id}/add-expense?scanned=1` as any)
      } else {
        router.push(`/project/${id}/add-expense` as any)
      }
    } catch (e) {
      router.push(`/project/${id}/add-expense` as any)
    }
    setScanning(false)
  }

  function openEdit(expense: any) {
    setEditingExpense(expense)
    setVendor(expense.vendor)
    setDescription(expense.description || "")
    setAmount(expense.amount.toString())
    setDate(dateKeyOf(expense.date))
    setCostCodeId(expense.costCodeId || null)
  }

  function closeEdit() {
    setEditingExpense(null)
    setVendor("")
    setDescription("")
    setAmount("")
    setDate("")
  }

  async function saveEdit() {
    if (!vendor || !amount) {
      Alert.alert("Error", "Vendor and amount are required")
      return
    }
    setSaving(true)
    try {
      const res = await fetch(`${API_URL}/api/mobile/projects/${id}/expenses/${editingExpense.id}`, {
        method: "PATCH",
        headers: { "Authorization": `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ vendor, description, amount: parseFloat(amount), date, ...(codes.length ? { costCodeId } : {}) })
      })
      const data = await res.json()
      if (data.expense) {
        setExpenses(prev => prev.map(e => e.id === data.expense.id ? data.expense : e))
        closeEdit()
      } else {
        Alert.alert("Error", "Could not update expense")
      }
    } catch (e) {
      Alert.alert("Error", "Connection error")
    }
    setSaving(false)
  }

  async function deleteExpense(expenseId: string) {
    Alert.alert("Delete Expense", "Are you sure?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete", style: "destructive", onPress: async () => {
          try {
            const res = await fetch(`${API_URL}/api/mobile/projects/${id}/expenses/${expenseId}`, {
              method: "DELETE",
              headers: { "Authorization": `Bearer ${token}` }
            })
            if (res.ok) setExpenses(prev => prev.filter(e => e.id !== expenseId))
            else Alert.alert("Error", "Could not delete expense")
          } catch (e) {
            Alert.alert("Error", "Connection error")
          }
        }
      }
    ])
  }

  const total = expenses.reduce((sum, e) => sum + e.amount, 0)

  if (loading) return <View style={styles.center}><ActivityIndicator color={colors.tint} /></View>

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.headerBanner}>
          <CircleButton icon="chevron-back" label="Back" onPress={() => router.back()} />
          <Text style={styles.title}>Expenses</Text>
          {expenses.length > 0 && (
            <View style={styles.headerStats}>
              <Text style={styles.headerTotal}>${total.toLocaleString("en-US", { minimumFractionDigits: 2 })}</Text>
              <Text style={styles.headerSub}>{expenses.length} expense{expenses.length !== 1 ? "s" : ""}</Text>
            </View>
          )}
        </View>

        {expenses.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No expenses yet</Text>
            <Text style={styles.emptySub}>Scan a receipt or add manually</Text>
          </View>
        ) : (
          expenses.map(expense => (
            <TouchableOpacity
              key={expense.id}
              style={styles.expenseCard}
              onPress={() => openEdit(expense)}
              activeOpacity={0.8}
            >
              <View style={styles.expenseLeft}>
                <View style={styles.expenseIconBox}>
                  <View style={styles.expenseIconDot} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.expenseVendor}>{expense.vendor}</Text>
                  {expense.description ? <Text style={styles.expenseDesc} numberOfLines={1}>{expense.description}</Text> : null}
                  <Text style={styles.expenseDate}>
                    {parseDateOnly(expense.date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                    {expense._count?.splits ? `  ·  Split across ${expense._count.splits} code${expense._count.splits === 1 ? "" : "s"}` : expense.costCode ? `  ·  ${expense.costCode.code}` : codes.length ? "  ·  No cost code" : ""}
                  </Text>
                </View>
              </View>
              <View style={styles.expenseRight}>
                <Text style={styles.expenseAmount}>${expense.amount.toLocaleString()}</Text>
                <TouchableOpacity onPress={() => deleteExpense(expense.id)} style={styles.deleteBtn}>
                  <Text style={styles.deleteBtnText}>Delete</Text>
                </TouchableOpacity>
              </View>
            </TouchableOpacity>
          ))
        )}
      </ScrollView>

      <View style={styles.fab}>
        <TouchableOpacity style={styles.fabBtn} onPress={scanReceipt} disabled={scanning}>
          {scanning ? <ActivityIndicator color="white" /> : <Text style={styles.fabText}>Scan Receipt</Text>}
        </TouchableOpacity>
        <TouchableOpacity style={[styles.fabBtn, styles.fabSecondary]} onPress={() => router.push(`/project/${id}/add-expense` as any)}>
          <Text style={styles.fabText}>Add Expense</Text>
        </TouchableOpacity>
      </View>

      <SplitSheet
        visible={!!splitting} projectId={String(id)} kind="expense" id={splitting} token={token} codes={codes}
        onClose={() => setSplitting(null)} onSaved={() => { setSplitting(null); loadExpenses() }}
      />

      <Modal visible={!!editingExpense} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Edit Expense</Text>
            <View style={styles.field}>
              <Text style={styles.label}>Vendor *</Text>
              <TextInput style={styles.input} value={vendor} onChangeText={setVendor} placeholder="Home Depot" placeholderTextColor={colors.chevron} />
            </View>
            <View style={styles.field}>
              <Text style={styles.label}>Description</Text>
              <TextInput style={styles.input} value={description} onChangeText={setDescription} placeholder="Lumber, screws..." placeholderTextColor={colors.chevron} />
            </View>
            <View style={styles.twoCol}>
              <View style={[styles.field, { flex: 1 }]}>
                <Text style={styles.label}>Amount *</Text>
                <TextInput style={styles.input} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0.00" placeholderTextColor={colors.chevron} />
              </View>
              <View style={[styles.field, { flex: 1 }]}>
                <Text style={styles.label}>Date</Text>
                <TextInput style={styles.input} value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" placeholderTextColor={colors.chevron} />
              </View>
            </View>
            {codes.length > 0 && (
              <View style={styles.field}>
                <CostCodePicker codes={codes} value={costCodeId} onChange={setCostCodeId} label={editingExpense?._count?.splits ? "Cost code (for the part that isn't split)" : "Cost code"} />
                <TouchableOpacity
                  onPress={() => { const id = editingExpense.id; closeEdit(); setTimeout(() => setSplitting(id), 350) }}
                  style={{ marginTop: 10, flexDirection: "row", alignItems: "center", gap: 6 }} accessibilityRole="button"
                >
                  <Text style={{ color: colors.tint, fontWeight: "600", fontSize: 15 }}>
                    {editingExpense?._count?.splits ? "Change the split" : editingExpense?._count?.lineItems ? `Split across cost codes (${editingExpense._count.lineItems} scanned lines)` : "Split across cost codes"}
                  </Text>
                </TouchableOpacity>
              </View>
            )}
            <View style={styles.modalBtns}>
              <TouchableOpacity style={styles.cancelBtn} onPress={closeEdit}>
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.saveBtn} onPress={saveEdit} disabled={saving}>
                {saving ? <ActivityIndicator color="white" size="small" /> : <Text style={styles.saveBtnText}>Save</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { paddingBottom: 160 },
  center: { flex: 1, justifyContent: "center", alignItems: "center" },
  headerBanner: { paddingHorizontal: 16, paddingTop: 60, paddingBottom: 8 },
  headerCircle: { display: "none" },
  backBtn: { marginBottom: 12 },
  backText: { color: colors.textSecondary, fontSize: 15, fontWeight: "600" },
  title: { fontSize: 34, lineHeight: 41, fontWeight: "700", color: colors.text, letterSpacing: -0.6, marginBottom: 6 },
  headerStats: { gap: 2 },
  headerTotal: { fontSize: 28, fontWeight: "700", color: colors.tint, letterSpacing: -0.5 },
  headerSub: { fontSize: 15, color: colors.textSecondary },
  emptyCard: { backgroundColor: "white", borderRadius: 14, padding: 40, alignItems: "center", marginHorizontal: 16 },
  emptyTitle: { fontSize: 16, fontWeight: "700", color: colors.text, marginBottom: 6 },
  emptySub: { fontSize: 13, color: colors.textSecondary, textAlign: "center" },
  expenseCard: { backgroundColor: "white", borderRadius: 16, padding: 14, marginHorizontal: 16, marginBottom: 10, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  expenseLeft: { flexDirection: "row", alignItems: "center", gap: 12, flex: 1, marginRight: 12 },
  expenseIconBox: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.tintSoft, justifyContent: "center", alignItems: "center" },
  expenseIconDot: { width: 14, height: 14, borderRadius: 4, backgroundColor: colors.accent },
  expenseVendor: { fontSize: 14, fontWeight: "700", color: colors.text, marginBottom: 2 },
  expenseDesc: { fontSize: 12, color: colors.textSecondary, marginBottom: 2 },
  expenseDate: { fontSize: 11, color: colors.textSecondary },
  expenseRight: { alignItems: "flex-end", gap: 6 },
  expenseAmount: { fontSize: 16, fontWeight: "700", color: colors.tint },
  deleteBtn: { backgroundColor: "#FEE2E2", borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  deleteBtnText: { fontSize: 11, color: colors.danger, fontWeight: "600" },
  fab: { position: "absolute", bottom: 30, left: 16, right: 16, gap: 10 },
  fabBtn: { backgroundColor: colors.charcoal, borderRadius: 14, padding: 16, alignItems: "center" },
  fabSecondary: { backgroundColor: colors.charcoal },
  fabText: { color: "white", fontSize: 15, fontWeight: "700" },
  modalOverlay: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.5)" },
  modalCard: { backgroundColor: "white", borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 24, paddingBottom: 40 },
  modalTitle: { fontSize: 18, fontWeight: "700", color: colors.text, marginBottom: 20 },
  field: { marginBottom: 14 },
  label: { fontSize: 13, fontWeight: "600", color: colors.text, marginBottom: 6 },
  input: { backgroundColor: colors.fillSubtle, borderRadius: 10, padding: 12, fontSize: 15, color: colors.text },
  twoCol: { flexDirection: "row", gap: 12 },
  modalBtns: { flexDirection: "row", gap: 10, marginTop: 8 },
  cancelBtn: { flex: 1, backgroundColor: colors.fillSubtle, borderRadius: 10, padding: 13, alignItems: "center" },
  cancelText: { fontSize: 15, fontWeight: "600", color: colors.textSecondary },
  saveBtn: { flex: 1, backgroundColor: colors.charcoal, borderRadius: 10, padding: 13, alignItems: "center" },
  saveBtnText: { color: "white", fontSize: 15, fontWeight: "700" },
})