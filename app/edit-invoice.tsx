import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, ActivityIndicator, Alert, KeyboardAvoidingView, Platform } from "react-native"
import { useEffect, useState } from "react"
import { useAuth } from "@/lib/auth"
import { useRouter, useLocalSearchParams } from "expo-router"
import { API_URL } from "@/lib/api"

interface LineItem {
  id: string
  description: string
  quantity: string
  rate: string
}

export default function EditInvoiceScreen() {
  const { token } = useAuth()
  const router = useRouter()
  const { id } = useLocalSearchParams<{ id: string }>()

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [invoice, setInvoice] = useState<any>(null)

  // Form fields
  const [clientName, setClientName] = useState("")
  const [clientEmail, setClientEmail] = useState("")
  const [clientAddress, setClientAddress] = useState("")
  const [dueDate, setDueDate] = useState("")
  const [invoiceDate, setInvoiceDate] = useState("")
  const [terms, setTerms] = useState("Net 30")
  const [notes, setNotes] = useState("")
  const [taxRate, setTaxRate] = useState("")
  const [discount, setDiscount] = useState("")
  const [discountType, setDiscountType] = useState<"percent" | "flat">("percent")
  const [lineItems, setLineItems] = useState<LineItem[]>([{ id: "1", description: "", quantity: "1", rate: "" }])

  useEffect(() => {
    if (token && id) loadInvoice()
  }, [token, id])

  async function loadInvoice() {
    try {
      const res = await fetch(`${API_URL}/api/mobile/invoices/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      const data = await res.json()
      if (data.invoice) {
        const inv = data.invoice
        setInvoice(inv)
        setClientName(inv.clientName || "")
        setClientEmail(inv.clientEmail || "")
        setNotes(inv.notes || "")
        setDueDate(inv.dueDate ? new Date(inv.dueDate).toISOString().split("T")[0] : "")

        // Parse lineItems JSON
        if (inv.lineItems) {
          const parsed = typeof inv.lineItems === "string" ? JSON.parse(inv.lineItems) : inv.lineItems
          setClientAddress(parsed.clientAddress || "")
          setInvoiceDate(parsed.invoiceDate || inv.createdAt?.split("T")[0] || "")
          setTerms(parsed.terms || "Net 30")
          setTaxRate(parsed.taxRate?.toString() || "")
          setDiscount(parsed.discount?.toString() || "")
          setDiscountType(parsed.discountType || "percent")

          if (parsed.items?.length > 0) {
            setLineItems(
              parsed.items.map((item: any, i: number) => ({
                id: (i + 1).toString(),
                description: item.description || "",
                quantity: (item.quantity || 1).toString(),
                rate: (item.rate || item.amount || 0).toString(),
              }))
            )
          }
        }
      } else {
        Alert.alert("Error", "Invoice not found")
        router.back()
      }
    } catch (e) {
      Alert.alert("Error", "Could not load invoice")
      router.back()
    }
    setLoading(false)
  }

  function addLineItem() {
    setLineItems(prev => [...prev, { id: Date.now().toString(), description: "", quantity: "1", rate: "" }])
  }

  function removeLineItem(id: string) {
    if (lineItems.length <= 1) return
    setLineItems(prev => prev.filter(li => li.id !== id))
  }

  function updateLineItem(id: string, field: keyof LineItem, value: string) {
    setLineItems(prev => prev.map(li => (li.id === id ? { ...li, [field]: value } : li)))
  }

  // Calculations
  const subtotal = lineItems.reduce((sum, li) => sum + (parseFloat(li.quantity) || 0) * (parseFloat(li.rate) || 0), 0)
  const taxRateNum = parseFloat(taxRate) || 0
  const discountNum = parseFloat(discount) || 0
  const discountAmount = discountType === "percent" ? subtotal * (discountNum / 100) : discountNum
  const taxableAmount = subtotal - discountAmount
  const taxAmount = taxableAmount * (taxRateNum / 100)
  const total = taxableAmount + taxAmount

  async function handleSave() {
    if (lineItems.filter(li => li.description && parseFloat(li.rate) > 0).length === 0) {
      Alert.alert("Error", "Add at least one line item with a description and rate")
      return
    }
    setSaving(true)
    try {
      const items = lineItems
        .filter(li => li.description && parseFloat(li.rate) > 0)
        .map(li => ({
          description: li.description,
          quantity: parseFloat(li.quantity) || 1,
          rate: parseFloat(li.rate) || 0,
          amount: (parseFloat(li.quantity) || 1) * (parseFloat(li.rate) || 0),
        }))

      const res = await fetch(`${API_URL}/api/mobile/invoices/${id}`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          clientName,
          clientEmail,
          dueDate: dueDate || null,
          notes,
          lineItems: {
            items,
            subtotal,
            discount: discountNum,
            discountType,
            discountAmount,
            taxRate: taxRateNum,
            taxAmount,
            total,
            terms,
            clientAddress,
            invoiceDate,
          },
        }),
      })

      const data = await res.json()
      if (data.invoice) {
        Alert.alert("Saved", "Invoice updated successfully")
        router.back()
      } else {
        Alert.alert("Error", data.error || "Could not save invoice")
      }
    } catch (e) {
      Alert.alert("Error", "Connection error")
    }
    setSaving(false)
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color="#F97316" />
      </View>
    )
  }

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={styles.content}>
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.headerCircle} />
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <Text style={styles.backText}>← Back</Text>
          </TouchableOpacity>
          <Text style={styles.title}>Edit Invoice</Text>
          <Text style={styles.subtitle}>{invoice?.invoiceNumber}</Text>
        </View>

        {/* Client Info */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Client Info</Text>
          <View style={styles.field}>
            <Text style={styles.label}>Client Name</Text>
            <TextInput style={styles.input} value={clientName} onChangeText={setClientName} placeholder="Client name" placeholderTextColor="#9CA3AF" />
          </View>
          <View style={styles.field}>
            <Text style={styles.label}>Client Email</Text>
            <TextInput style={styles.input} value={clientEmail} onChangeText={setClientEmail} placeholder="email@example.com" placeholderTextColor="#9CA3AF" keyboardType="email-address" autoCapitalize="none" />
          </View>
          <View style={styles.field}>
            <Text style={styles.label}>Client Address</Text>
            <TextInput style={styles.input} value={clientAddress} onChangeText={setClientAddress} placeholder="123 Main St, City, State" placeholderTextColor="#9CA3AF" />
          </View>
        </View>

        {/* Dates & Terms */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Dates & Terms</Text>
          <View style={styles.row}>
            <View style={[styles.field, { flex: 1 }]}>
              <Text style={styles.label}>Invoice Date</Text>
              <TextInput style={styles.input} value={invoiceDate} onChangeText={setInvoiceDate} placeholder="YYYY-MM-DD" placeholderTextColor="#9CA3AF" />
            </View>
            <View style={[styles.field, { flex: 1 }]}>
              <Text style={styles.label}>Due Date</Text>
              <TextInput style={styles.input} value={dueDate} onChangeText={setDueDate} placeholder="YYYY-MM-DD" placeholderTextColor="#9CA3AF" />
            </View>
          </View>
          <View style={styles.field}>
            <Text style={styles.label}>Terms</Text>
            <View style={styles.termsRow}>
              {["Net 15", "Net 30", "Net 45", "Net 60"].map(t => (
                <TouchableOpacity key={t} style={[styles.termChip, terms === t && styles.termChipActive]} onPress={() => setTerms(t)}>
                  <Text style={[styles.termChipText, terms === t && styles.termChipTextActive]}>{t}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </View>

        {/* Line Items */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Line Items</Text>
          {lineItems.map((li, i) => (
            <View key={li.id} style={styles.lineItemCard}>
              <View style={styles.lineItemHeader}>
                <Text style={styles.lineItemNum}>#{i + 1}</Text>
                {lineItems.length > 1 && (
                  <TouchableOpacity onPress={() => removeLineItem(li.id)}>
                    <Text style={styles.removeText}>Remove</Text>
                  </TouchableOpacity>
                )}
              </View>
              <View style={styles.field}>
                <TextInput style={styles.input} value={li.description} onChangeText={v => updateLineItem(li.id, "description", v)} placeholder="Description (e.g. Framing labor)" placeholderTextColor="#9CA3AF" />
              </View>
              <View style={styles.row}>
                <View style={[styles.field, { flex: 1 }]}>
                  <Text style={styles.label}>Qty</Text>
                  <TextInput style={styles.input} value={li.quantity} onChangeText={v => updateLineItem(li.id, "quantity", v)} keyboardType="decimal-pad" placeholderTextColor="#9CA3AF" />
                </View>
                <View style={[styles.field, { flex: 1 }]}>
                  <Text style={styles.label}>Rate ($)</Text>
                  <TextInput style={styles.input} value={li.rate} onChangeText={v => updateLineItem(li.id, "rate", v)} placeholder="0.00" keyboardType="decimal-pad" placeholderTextColor="#9CA3AF" />
                </View>
                <View style={[styles.field, { flex: 1 }]}>
                  <Text style={styles.label}>Amount</Text>
                  <View style={styles.amountBox}>
                    <Text style={styles.amountText}>${((parseFloat(li.quantity) || 0) * (parseFloat(li.rate) || 0)).toFixed(2)}</Text>
                  </View>
                </View>
              </View>
            </View>
          ))}
          <TouchableOpacity style={styles.addBtn} onPress={addLineItem}>
            <Text style={styles.addBtnText}>+ Add Line Item</Text>
          </TouchableOpacity>
        </View>

        {/* Tax & Discount */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Tax & Discount</Text>
          <View style={styles.row}>
            <View style={[styles.field, { flex: 1 }]}>
              <Text style={styles.label}>Tax Rate (%)</Text>
              <TextInput style={styles.input} value={taxRate} onChangeText={setTaxRate} placeholder="0" keyboardType="decimal-pad" placeholderTextColor="#9CA3AF" />
            </View>
            <View style={[styles.field, { flex: 1 }]}>
              <Text style={styles.label}>Discount</Text>
              <TextInput style={styles.input} value={discount} onChangeText={setDiscount} placeholder="0" keyboardType="decimal-pad" placeholderTextColor="#9CA3AF" />
            </View>
            <View style={[styles.field, { width: 70 }]}>
              <Text style={styles.label}>Type</Text>
              <TouchableOpacity style={styles.typeToggle} onPress={() => setDiscountType(discountType === "percent" ? "flat" : "percent")}>
                <Text style={styles.typeToggleText}>{discountType === "percent" ? "%" : "$"}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {/* Notes */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Notes</Text>
          <TextInput style={[styles.input, { height: 80, textAlignVertical: "top" }]} value={notes} onChangeText={setNotes} placeholder="Payment terms, thank you message, etc." placeholderTextColor="#9CA3AF" multiline />
        </View>

        {/* Totals */}
        <View style={styles.totalsCard}>
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Subtotal</Text>
            <Text style={styles.totalValue}>${subtotal.toFixed(2)}</Text>
          </View>
          {discountAmount > 0 && (
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Discount {discountType === "percent" ? `(${discountNum}%)` : ""}</Text>
              <Text style={[styles.totalValue, { color: "#16A34A" }]}>-${discountAmount.toFixed(2)}</Text>
            </View>
          )}
          {taxAmount > 0 && (
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Tax ({taxRateNum}%)</Text>
              <Text style={styles.totalValue}>${taxAmount.toFixed(2)}</Text>
            </View>
          )}
          <View style={styles.totalDivider} />
          <View style={styles.totalRow}>
            <Text style={styles.grandTotalLabel}>Total</Text>
            <Text style={styles.grandTotalValue}>${total.toFixed(2)}</Text>
          </View>
        </View>

        {/* Save button */}
        <View style={styles.saveArea}>
          <TouchableOpacity style={styles.saveBtn} onPress={handleSave} disabled={saving}>
            {saving ? (
              <ActivityIndicator color="white" size="small" />
            ) : (
              <Text style={styles.saveBtnText}>Save Changes</Text>
            )}
          </TouchableOpacity>
          <TouchableOpacity style={styles.cancelBtn} onPress={() => router.back()}>
            <Text style={styles.cancelBtnText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F5F4F0" },
  content: { paddingBottom: 40 },
  center: { flex: 1, justifyContent: "center", alignItems: "center" },
  header: { backgroundColor: "#1C1F26", padding: 20, paddingTop: 60, paddingBottom: 20, position: "relative", overflow: "hidden" },
  headerCircle: { position: "absolute", top: -60, right: -60, width: 200, height: 200, borderRadius: 100, backgroundColor: "rgba(249,115,22,0.08)" },
  backBtn: { marginBottom: 8 },
  backText: { color: "rgba(255,255,255,0.6)", fontSize: 15, fontWeight: "600" },
  title: { fontSize: 24, fontWeight: "700", color: "white", letterSpacing: -0.5 },
  subtitle: { fontSize: 13, color: "rgba(255,255,255,0.4)", marginTop: 4 },
  section: { backgroundColor: "white", borderRadius: 14, padding: 16, marginHorizontal: 16, marginTop: 12, borderWidth: 1, borderColor: "#E8E6E1" },
  sectionTitle: { fontSize: 14, fontWeight: "700", color: "#1A1A1A", marginBottom: 12, letterSpacing: -0.3 },
  field: { marginBottom: 10 },
  label: { fontSize: 12, fontWeight: "600", color: "#6B7280", marginBottom: 4 },
  input: { backgroundColor: "#F9FAFB", borderRadius: 10, padding: 12, fontSize: 15, color: "#1A1A1A", borderWidth: 1, borderColor: "#E8E6E1" },
  row: { flexDirection: "row", gap: 10 },
  termsRow: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  termChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 99, backgroundColor: "#F3F4F6", borderWidth: 1, borderColor: "#E8E6E1" },
  termChipActive: { backgroundColor: "#1C1F26", borderColor: "#1C1F26" },
  termChipText: { fontSize: 12, fontWeight: "600", color: "#6B7280" },
  termChipTextActive: { color: "white" },
  lineItemCard: { backgroundColor: "#FAFAFA", borderRadius: 10, padding: 12, marginBottom: 10, borderWidth: 1, borderColor: "#E8E6E1" },
  lineItemHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 },
  lineItemNum: { fontSize: 12, fontWeight: "700", color: "#F97316" },
  removeText: { fontSize: 12, fontWeight: "600", color: "#DC2626" },
  amountBox: { backgroundColor: "#F3F4F6", borderRadius: 10, padding: 12, borderWidth: 1, borderColor: "#E8E6E1", justifyContent: "center" },
  amountText: { fontSize: 15, fontWeight: "700", color: "#1A1A1A" },
  addBtn: { backgroundColor: "#FFF7ED", borderRadius: 10, padding: 12, alignItems: "center", borderWidth: 1, borderColor: "#FDBA74", marginTop: 4 },
  addBtnText: { fontSize: 14, fontWeight: "700", color: "#F97316" },
  typeToggle: { backgroundColor: "#F3F4F6", borderRadius: 10, padding: 12, alignItems: "center", borderWidth: 1, borderColor: "#E8E6E1" },
  typeToggleText: { fontSize: 16, fontWeight: "700", color: "#1A1A1A" },
  totalsCard: { backgroundColor: "white", borderRadius: 14, padding: 16, marginHorizontal: 16, marginTop: 12, borderWidth: 1, borderColor: "#E8E6E1" },
  totalRow: { flexDirection: "row", justifyContent: "space-between", marginBottom: 6 },
  totalLabel: { fontSize: 13, color: "#6B7280" },
  totalValue: { fontSize: 13, fontWeight: "600", color: "#1A1A1A" },
  totalDivider: { height: 2, backgroundColor: "#1C1F26", marginVertical: 8 },
  grandTotalLabel: { fontSize: 16, fontWeight: "700", color: "#1A1A1A" },
  grandTotalValue: { fontSize: 18, fontWeight: "700", color: "#F97316" },
  saveArea: { padding: 16, gap: 10 },
  saveBtn: { backgroundColor: "#F97316", borderRadius: 14, padding: 16, alignItems: "center" },
  saveBtnText: { color: "white", fontSize: 16, fontWeight: "700" },
  cancelBtn: { backgroundColor: "#F3F4F6", borderRadius: 14, padding: 14, alignItems: "center" },
  cancelBtnText: { fontSize: 15, fontWeight: "600", color: "#6B7280" },
})
