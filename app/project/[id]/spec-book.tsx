import { useLocalSearchParams, useRouter } from "expo-router"
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, TextInput, Modal, Alert, KeyboardAvoidingView, Platform, Pressable } from "react-native"
import * as DocumentPicker from "expo-document-picker"
import * as FileSystem from "expo-file-system/legacy"
import { useEffect, useState } from "react"
import { useAuth } from "@/lib/auth"
import { API_URL } from "@/lib/api"
import { Ionicons } from "@expo/vector-icons"
import { colors } from "@/lib/theme"
import { CircleButton, Button } from "@/components/ui"
import { openFile } from "@/lib/files"

// Fields offered when adding an item from the phone (the rest can be filled in on the website).
const ADD_FIELDS: { key: string; label: string; placeholder?: string; multiline?: boolean }[] = [
  { key: "name", label: "Item", placeholder: "e.g. Kitchen faucet" },
  { key: "brand", label: "Manufacturer" },
  { key: "model", label: "Model / SKU" },
  { key: "color", label: "Color / Finish" },
  { key: "size", label: "Size / Dims" },
  { key: "qty", label: "Quantity" },
  { key: "location", label: "Location" },
  { key: "supplier", label: "Supplier" },
  { key: "notes", label: "Notes", multiline: true },
]

const formatSize = (bytes: number) => bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`

const STATUS_COLORS: Record<string, { bg: string; text: string }> = {
  "Selected": { bg: "#DBEAFE", text: "#2563EB" },
  "Approved": { bg: "#DCFCE7", text: "#16A34A" },
  "Ordered": { bg: "#FEF3C7", text: "#D97706" },
  "Received": { bg: "#F3E8FF", text: "#7C3AED" },
  "Installed": { bg: "#D1FAE5", text: "#059669" },
}

export default function SpecBookScreen() {
  const { id } = useLocalSearchParams()
  const { token, user } = useAuth()
  const router = useRouter()
  // Clients and subcontractors can look; the company's own team can add items and files.
  const canEdit = !!user && user.role !== "CLIENT" && user.role !== "SUBCONTRACTOR"
  const [adding, setAdding] = useState<null | { roomId: string; catKey: string; label: string }>(null)
  const [form, setForm] = useState<Record<string, string>>({})
  const [savingItem, setSavingItem] = useState(false)
  const [uploadingItem, setUploadingItem] = useState<string | null>(null)
  const [specBook, setSpecBook] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [expandedRoom, setExpandedRoom] = useState<string | null>(null)
  const [expandedItem, setExpandedItem] = useState<string | null>(null)
  const [search, setSearch] = useState("")

  useEffect(() => {
    if (token && id) loadSpecBook()
  }, [token, id])

  async function loadSpecBook() {
    try {
      const res = await fetch(`${API_URL}/api/mobile/projects/${id}/spec-book`, {
        headers: { "Authorization": `Bearer ${token}` }
      })
      const data = await res.json()
      if (data.specBook) {
        setSpecBook(data.specBook)
        const rooms = data.specBook.data?.rooms?.filter((r: any) => r.active) || []
        if (rooms.length > 0) setExpandedRoom(current => current ?? rooms[0].id)
      }
    } catch (e) { console.log("Spec book error:", e) }
    setLoading(false)
  }

  async function api(path: string, init: RequestInit = {}) {
    const res = await fetch(`${API_URL}/api/mobile/projects/${id}/spec-book${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init.headers || {}) },
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data.error || "Something went wrong. Please try again.")
    return data
  }

  async function saveNewItem() {
    if (!adding) return
    if (!form.name?.trim()) { Alert.alert("Item name needed", "Give the item a name."); return }
    setSavingItem(true)
    try {
      const { item } = await api("/items", { method: "POST", body: JSON.stringify({ roomId: adding.roomId, catKey: adding.catKey, item: form }) })
      setAdding(null)
      setForm({})
      setExpandedRoom(adding.roomId)
      setExpandedItem(item.id)
      await loadSpecBook()
    } catch (e: any) {
      Alert.alert("Couldn't add item", e.message)
    }
    setSavingItem(false)
  }

  async function attachFile(itemId: string) {
    const picked = await DocumentPicker.getDocumentAsync({ type: ["application/pdf"], copyToCacheDirectory: true, multiple: false })
    if (picked.canceled || !picked.assets?.[0]) return
    const file = picked.assets[0]
    const contentType = file.mimeType || "application/pdf"
    let size = file.size ?? 0
    if (!size) { const info = await FileSystem.getInfoAsync(file.uri); size = info.exists ? info.size : 0 }
    setUploadingItem(itemId)
    try {
      const { uploadUrl, fileUrl } = await api("/attachments/sign", { method: "POST", body: JSON.stringify({ itemId, fileName: file.name, contentType, size }) })
      // Straight to private storage: big PDFs never pass through our server.
      const upload = await FileSystem.uploadAsync(uploadUrl, file.uri, {
        httpMethod: "PUT", uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT, headers: { "Content-Type": contentType },
      })
      if (upload.status < 200 || upload.status >= 300) throw new Error("The upload didn't finish. Check your connection and try again.")
      await api("/attachments", { method: "POST", body: JSON.stringify({ itemId, fileUrl, name: file.name, size, contentType }) })
      await loadSpecBook()
    } catch (e: any) {
      Alert.alert("Couldn't attach file", e.message)
    }
    setUploadingItem(null)
  }

  function removeFile(itemId: string, attachment: any) {
    Alert.alert("Remove this file?", `${attachment.name} will be removed from this item and from the project's documents.`, [
      { text: "Cancel", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: async () => {
        try {
          await api(`/attachments?itemId=${encodeURIComponent(itemId)}&documentId=${encodeURIComponent(attachment.documentId)}`, { method: "DELETE" })
          await loadSpecBook()
        } catch (e: any) { Alert.alert("Couldn't remove file", e.message) }
      } },
    ])
  }

  function getItemCode(roomCode: string, catKey: string, idx: number) {
    return `${roomCode}-${catKey}-${String(idx + 1).padStart(2, "0")}`
  }

  if (loading) return <View style={styles.center}><ActivityIndicator color={colors.tint} /></View>

  if (!specBook) return (
    <View style={styles.center}>
      <Ionicons name="book-outline" size={48} color={colors.textSecondary} />
      <Text style={styles.emptyText}>No spec book for this project</Text>
      <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
        <Text style={styles.backBtnText}>Go back</Text>
      </TouchableOpacity>
    </View>
  )

  const rooms = (specBook.data?.rooms || []).filter((r: any) => r.active)
  const meta = specBook.meta || {}

  const filteredRooms = search
    ? rooms.map((r: any) => ({
        ...r,
        categories: r.categories.filter((c: any) => c.active).map((c: any) => ({
          ...c,
          items: c.items.filter((i: any) =>
            [i.name, i.brand, i.model, i.color, i.colorCode, i.supplier]
              .some((v: string) => v?.toLowerCase().includes(search.toLowerCase()))
          )
        })).filter((c: any) => c.items.length > 0)
      })).filter((r: any) => r.categories.length > 0)
    : rooms

  const totalItems = rooms.reduce((s: number, r: any) => s + r.categories.filter((c: any) => c.active).reduce((s2: number, c: any) => s2 + c.items.length, 0), 0)
  const filledItems = rooms.reduce((s: number, r: any) => s + r.categories.filter((c: any) => c.active).reduce((s2: number, c: any) => s2 + c.items.filter((i: any) => i.brand || i.model || i.color).length, 0), 0)

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <CircleButton icon="chevron-back" label="Back" onPress={() => router.back()} />
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Spec Book</Text>
          <Text style={styles.headerSub}>{meta.projectName} · {filledItems}/{totalItems} specified</Text>
        </View>
      </View>

      {/* Progress bar */}
      <View style={styles.progressWrap}>
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${totalItems > 0 ? (filledItems / totalItems) * 100 : 0}%` }]} />
        </View>
      </View>

      {/* Search */}
      <View style={styles.searchWrap}>
        <Ionicons name="search" size={16} color={colors.textSecondary} style={{ marginRight: 8 }} />
        <TextInput value={search} onChangeText={setSearch} placeholder="Search specs..." placeholderTextColor={colors.chevron} style={styles.searchInput} />
        {search ? (
          <TouchableOpacity onPress={() => setSearch("")}>
            <Ionicons name="close-circle" size={18} color={colors.textSecondary} />
          </TouchableOpacity>
        ) : null}
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
        {filteredRooms.map((room: any) => (
          <View key={room.id} style={styles.roomCard}>
            <TouchableOpacity onPress={() => setExpandedRoom(expandedRoom === room.id ? null : room.id)} style={styles.roomHeader}>
              <Ionicons name={expandedRoom === room.id ? "chevron-down" : "chevron-forward"} size={16} color={colors.textSecondary} />
              <Text style={styles.roomCode}>{room.code}</Text>
              <Text style={styles.roomName}>{room.name}</Text>
              <View style={styles.badge}>
                <Text style={styles.badgeText}>
                  {room.categories.filter((c: any) => c.active).reduce((s: number, c: any) => s + c.items.length, 0)}
                </Text>
              </View>
            </TouchableOpacity>

            {expandedRoom === room.id && room.categories.filter((c: any) => c.active).map((cat: any) => (
              <View key={cat.key}>
                <View style={styles.catHeader}>
                  <Text style={styles.catName}>{cat.name}</Text>
                  <Text style={styles.catCount}>({cat.items.length})</Text>
                  {canEdit && !search && (
                    <Pressable
                      onPress={() => { setForm({}); setAdding({ roomId: room.id, catKey: cat.key, label: `${room.name} · ${cat.name}` }) }}
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel={`Add item to ${cat.name}`}
                      style={({ pressed }) => [styles.addChip, pressed && { opacity: 0.6 }]}
                    >
                      <Ionicons name="add" size={16} color={colors.text} />
                      <Text style={styles.addChipText}>Add</Text>
                    </Pressable>
                  )}
                </View>

                {cat.items.map((item: any, idx: number) => {
                  const code = getItemCode(room.code, cat.key, idx)
                  const isExpanded = expandedItem === item.id
                  const hasSpecs = item.brand || item.model || item.color

                  return (
                    <TouchableOpacity key={item.id} onPress={() => setExpandedItem(isExpanded ? null : item.id)} activeOpacity={0.7}>
                      <View style={styles.itemRow}>
                        <Text style={styles.itemCode}>{code}</Text>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.itemName}>{item.name || "—"}</Text>
                          {!isExpanded && hasSpecs && (
                            <Text style={styles.itemPreview}>{[item.brand, item.model, item.color].filter(Boolean).join(" · ")}</Text>
                          )}
                        </View>
                        {item.swatch && item.swatch !== "#eae9e9" && (
                          <View style={[styles.swatch, { backgroundColor: item.swatch }]} />
                        )}
                        {item.status ? (
                          <View style={[styles.statusBadge, { backgroundColor: STATUS_COLORS[item.status]?.bg || "#F3F4F6" }]}>
                            <Text style={[styles.statusText, { color: STATUS_COLORS[item.status]?.text || "#6B7280" }]}>{item.status}</Text>
                          </View>
                        ) : null}
                      </View>

                      {isExpanded && (
                        <View style={styles.itemDetails}>
                          {[
                            { label: "Manufacturer", value: item.brand },
                            { label: "Model / SKU", value: item.model },
                            { label: "Color / Finish", value: item.color },
                            { label: "Color Code", value: item.colorCode },
                            { label: "Size", value: item.size },
                            { label: "Quantity", value: item.qty },
                            { label: "Location", value: item.location },
                            { label: "Supplier", value: item.supplier },
                            { label: "Lead Time", value: item.lead },
                            { label: "Installer", value: item.installer },
                          ].filter(f => f.value).map((f, i) => (
                            <View key={i} style={styles.detailField}>
                              <Text style={styles.detailLabel}>{f.label}</Text>
                              <Text style={styles.detailValue}>{f.value}</Text>
                            </View>
                          ))}
                          {item.notes ? (
                            <View style={styles.notesBox}>
                              <Text style={styles.detailLabel}>Notes</Text>
                              <Text style={styles.notesText}>{item.notes}</Text>
                            </View>
                          ) : null}
                          {(item.attachments?.length > 0 || canEdit) && (
                            <View style={styles.filesBox}>
                              <Text style={styles.detailLabel}>Documents</Text>
                              {(item.attachments || []).map((a: any) => (
                                <Pressable key={a.id} onPress={() => openFile(a.url, token)} onLongPress={canEdit ? () => removeFile(item.id, a) : undefined}
                                  accessibilityRole="button" accessibilityLabel={`Open ${a.name}`} accessibilityHint={canEdit ? "Long press to remove" : undefined}
                                  style={({ pressed }) => [styles.fileRow, pressed && { opacity: 0.6 }]}>
                                  <Ionicons name="document-text-outline" size={20} color={colors.danger} />
                                  <View style={{ flex: 1 }}>
                                    <Text style={styles.fileName} numberOfLines={1}>{a.name}</Text>
                                    <Text style={styles.fileMeta}>{[a.size ? formatSize(a.size) : null, a.uploadedByName].filter(Boolean).join(" · ")}</Text>
                                  </View>
                                  <Ionicons name="open-outline" size={16} color={colors.chevron} />
                                </Pressable>
                              ))}
                              {canEdit && (
                                <Button
                                  label={uploadingItem === item.id ? "Uploading…" : "Attach PDF"}
                                  icon="attach-outline"
                                  onPress={() => attachFile(item.id)}
                                  disabled={!!uploadingItem}
                                  style={{ marginTop: 6, alignSelf: "flex-start" }}
                                />
                              )}
                            </View>
                          )}
                        </View>
                      )}
                    </TouchableOpacity>
                  )
                })}
              </View>
            ))}
          </View>
        ))}
      </ScrollView>

      <Modal visible={!!adding} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setAdding(null)}>
        <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.background }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <View style={styles.sheetHeader}>
            <Pressable onPress={() => setAdding(null)} hitSlop={10} accessibilityRole="button"><Text style={styles.sheetCancel}>Cancel</Text></Pressable>
            <Text style={styles.sheetTitle}>New item</Text>
            <Pressable onPress={saveNewItem} disabled={savingItem} hitSlop={10} accessibilityRole="button">
              {savingItem ? <ActivityIndicator color={colors.tint} /> : <Text style={styles.sheetSave}>Add</Text>}
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
            <Text style={styles.sheetContext}>{adding?.label}</Text>
            {ADD_FIELDS.map(f => (
              <View key={f.key} style={{ marginBottom: 12 }}>
                <Text style={styles.fieldLabel}>{f.label}</Text>
                <TextInput
                  value={form[f.key] || ""}
                  onChangeText={v => setForm(prev => ({ ...prev, [f.key]: v }))}
                  placeholder={f.placeholder}
                  placeholderTextColor={colors.chevron}
                  multiline={f.multiline}
                  autoFocus={f.key === "name"}
                  style={[styles.fieldInput, f.multiline && { minHeight: 80, textAlignVertical: "top" }]}
                />
              </View>
            ))}
            <Text style={styles.sheetHint}>You can attach PDFs once the item is added.</Text>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: colors.background, gap: 12 },
  emptyText: { fontSize: 16, fontWeight: "600", color: colors.textSecondary },
  backBtn: { marginTop: 8, padding: 10 },
  backBtnText: { fontSize: 14, color: colors.tint, fontWeight: "600" },
  header: { flexDirection: "row", alignItems: "center", gap: 12 , paddingHorizontal: 16, paddingTop: 60, paddingBottom: 8 },
  headerBack: { padding: 4 },
  headerTitle: { fontSize: 18, fontWeight: "700", color: colors.text },
  headerSub: { fontSize: 15, color: colors.textSecondary, marginTop: 2 },
  progressWrap: { paddingHorizontal: 16, paddingBottom: 4 },
  progressTrack: { height: 4, backgroundColor: colors.track, borderRadius: 2, overflow: "hidden" },
  progressFill: { height: 4, backgroundColor: colors.accent, borderRadius: 2 },
  searchWrap: { flexDirection: "row", alignItems: "center", margin: 16, marginBottom: 8, backgroundColor: "white", borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10 },
  searchInput: { flex: 1, fontSize: 14, color: colors.text, padding: 0 },
  scroll: { flex: 1 },
  scrollContent: { padding: 16, paddingTop: 8, paddingBottom: 40 },
  roomCard: { marginBottom: 12, backgroundColor: "white", borderRadius: 12, overflow: "hidden" },
  roomHeader: { flexDirection: "row", alignItems: "center", padding: 14, gap: 8 },
  roomCode: { fontSize: 13, fontWeight: "800", color: colors.tint, width: 36 },
  roomName: { fontSize: 15, fontWeight: "700", color: colors.text, flex: 1 },
  badge: { backgroundColor: colors.fillSubtle, borderRadius: 99, paddingHorizontal: 8, paddingVertical: 2 },
  badgeText: { fontSize: 11, color: colors.textSecondary, fontWeight: "600" },
  catHeader: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: "rgba(28,31,38,0.03)", borderBottomWidth: 1, borderBottomColor: colors.separator },
  catName: { fontSize: 11, fontWeight: "700", color: colors.textSecondary },
  catCount: { fontSize: 11, color: colors.textSecondary },
  itemRow: { flexDirection: "row", alignItems: "center", paddingHorizontal: 14, paddingVertical: 10, gap: 8, borderBottomWidth: 1, borderBottomColor: colors.separator },
  itemCode: { fontSize: 11, fontWeight: "700", color: colors.tint, fontFamily: "monospace", width: 60 },
  itemName: { fontSize: 13, fontWeight: "600", color: colors.text },
  itemPreview: { fontSize: 11, color: colors.textSecondary, marginTop: 2 },
  swatch: { width: 14, height: 14, borderRadius: 3, borderWidth: 1, borderColor: "rgba(0,0,0,0.1)" },
  statusBadge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 99 },
  statusText: { fontSize: 11, fontWeight: "700" },
  itemDetails: { paddingHorizontal: 14, paddingBottom: 12, paddingLeft: 74, flexDirection: "row", flexWrap: "wrap", gap: 12 },
  detailField: { width: "45%" },
  detailLabel: { fontSize: 11, fontWeight: "700", color: colors.textSecondary },
  detailValue: { fontSize: 13, color: colors.text, marginTop: 1 },
  notesBox: { width: "100%", backgroundColor: "#FAFAF9", borderRadius: 6, padding: 8, marginTop: 4 },
  notesText: { fontSize: 12, color: colors.text, lineHeight: 18, marginTop: 2 },
  filesBox: { width: "100%", marginTop: 4, gap: 6 },
  fileRow: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: colors.fillSubtle, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8 },
  fileName: { fontSize: 14, fontWeight: "600", color: colors.text },
  fileMeta: { fontSize: 12, color: colors.textSecondary, marginTop: 1 },
  addChip: { marginLeft: "auto", flexDirection: "row", alignItems: "center", gap: 2, backgroundColor: colors.fill, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 4 },
  addChipText: { fontSize: 13, fontWeight: "600", color: colors.text },
  sheetHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.separator, backgroundColor: colors.card },
  sheetCancel: { fontSize: 17, color: colors.tint },
  sheetTitle: { fontSize: 17, fontWeight: "600", color: colors.text },
  sheetSave: { fontSize: 17, fontWeight: "700", color: colors.tint },
  sheetContext: { fontSize: 15, color: colors.textSecondary, marginBottom: 16 },
  fieldLabel: { fontSize: 13, fontWeight: "600", color: colors.textSecondary, marginBottom: 6 },
  fieldInput: { backgroundColor: colors.card, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 11, fontSize: 16, color: colors.text },
  sheetHint: { fontSize: 13, color: colors.textSecondary, marginTop: 4 },
})

