import { View, Text, StyleSheet, ScrollView, ActivityIndicator, TouchableOpacity, RefreshControl, Linking, Alert } from "react-native"
import { useEffect, useState } from "react"
import { useAuth } from "@/lib/auth"
import { API_URL } from "@/lib/api"
import * as DocumentPicker from "expo-document-picker"
import { colors } from "@/lib/theme"
import { openFile, isImageDocument, viewImageDocuments } from "@/lib/files"
import { useRouter } from "expo-router"

export default function ClientDocumentsScreen() {
  const { token } = useAuth()
  const router = useRouter()
  const [documents, setDocuments] = useState<any[]>([])
  const [projectId, setProjectId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [uploading, setUploading] = useState(false)

  useEffect(() => {
    if (token) loadDocuments()
  }, [token])

  async function loadDocuments() {
    try {
      const res = await fetch(`${API_URL}/api/mobile/client/project`, {
        headers: { "Authorization": `Bearer ${token}` }
      })
      const data = await res.json()
      setDocuments(data.project?.documents || [])
      setProjectId(data.project?.id || null)
    } catch (e) {
      console.log("Error loading documents:", e)
    }
    setLoading(false)
    setRefreshing(false)
  }

  async function uploadDocument() {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: "*/*",
        copyToCacheDirectory: true,
      })
      if (result.canceled) return

      const file = result.assets[0]
      setUploading(true)

      const formData = new FormData()
      formData.append("file", {
        uri: file.uri,
        name: file.name,
        type: file.mimeType || "application/octet-stream",
      } as any)
      formData.append("name", file.name)
      formData.append("category", "other")
      if (projectId) formData.append("projectId", projectId)

      const res = await fetch(`${API_URL}/api/mobile/documents`, {
        method: "POST",
        headers: { "Authorization": `Bearer ${token}` },
        body: formData,
      })
      const data = await res.json()
      if (data.document) {
        setDocuments(prev => [data.document, ...prev])
      } else {
        Alert.alert("Error", "Could not upload document")
      }
    } catch (e) {
      Alert.alert("Error", "Could not upload document")
    }
    setUploading(false)
  }

  function getFileIcon(mimeType: string) {
    if (mimeType?.includes("pdf")) return "PDF"
    if (mimeType?.includes("image")) return "IMG"
    if (mimeType?.includes("word")) return "DOC"
    if (mimeType?.includes("sheet") || mimeType?.includes("excel")) return "XLS"
    return "FILE"
  }

  function getFileColor(mimeType: string) {
    if (mimeType?.includes("pdf")) return "#DC2626"
    if (mimeType?.includes("image")) return "#3B82F6"
    if (mimeType?.includes("word")) return "#1D4ED8"
    if (mimeType?.includes("sheet") || mimeType?.includes("excel")) return "#16A34A"
    return "#6B7280"
  }

  function formatSize(bytes: number) {
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  }

  if (loading) return <View style={styles.center}><ActivityIndicator color={colors.tint} /></View>

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadDocuments() }} tintColor={colors.tint} />}
      >
        <View style={styles.headerBanner}>
          <Text style={styles.title}>Documents</Text>
          <Text style={styles.subtitle}>{documents.length} file{documents.length !== 1 ? "s" : ""}</Text>
          {projectId && (
            <TouchableOpacity onPress={() => router.push(`/project/${projectId}/drawings` as any)} style={{ marginTop: 10, alignSelf: "flex-start", backgroundColor: colors.charcoal, borderRadius: 99, paddingHorizontal: 14, paddingVertical: 7 }}>
              <Text style={{ color: "white", fontWeight: "600", fontSize: 13 }}>View drawings</Text>
            </TouchableOpacity>
          )}
        </View>

        {documents.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No documents yet</Text>
            <Text style={styles.emptySub}>Upload contracts, permits or other files</Text>
          </View>
        ) : (
          documents.map(doc => (
            <TouchableOpacity
              key={doc.id}
              style={styles.docCard}
              onPress={() => isImageDocument(doc) ? viewImageDocuments(router, documents, doc, token) : openFile(doc.fileUrl, token)}
              activeOpacity={0.8}
            >
              <View style={[styles.fileIconBox, { backgroundColor: getFileColor(doc.mimeType) + "15" }]}>
                <Text style={[styles.fileIconText, { color: getFileColor(doc.mimeType) }]}>{getFileIcon(doc.mimeType)}</Text>
              </View>
              <View style={styles.docInfo}>
                <Text style={styles.docName} numberOfLines={1}>{doc.name}</Text>
                {doc.description ? <Text style={styles.docDesc} numberOfLines={1}>{doc.description}</Text> : null}
                <Text style={styles.docMeta}>{formatSize(doc.fileSize)} · {new Date(doc.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</Text>
              </View>
              <Text style={styles.openText}>Open</Text>
            </TouchableOpacity>
          ))
        )}
      </ScrollView>

      <View style={styles.fab}>
        <TouchableOpacity style={styles.fabBtn} onPress={uploadDocument} disabled={uploading}>
          {uploading ? <ActivityIndicator color="white" /> : <Text style={styles.fabText}>Upload Document</Text>}
        </TouchableOpacity>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { paddingBottom: 190 },
  center: { flex: 1, justifyContent: "center", alignItems: "center" },
  headerBanner: { paddingHorizontal: 16, paddingTop: 60, paddingBottom: 8 },
  headerCircle: { display: "none" },
  title: { fontSize: 34, lineHeight: 41, fontWeight: "700", color: colors.text, letterSpacing: -0.6, marginBottom: 4 },
  subtitle: { fontSize: 15, color: colors.textSecondary },
  emptyCard: { backgroundColor: "white", borderRadius: 14, padding: 40, alignItems: "center", marginHorizontal: 16 },
  emptyTitle: { fontSize: 16, fontWeight: "700", color: colors.text, marginBottom: 6 },
  emptySub: { fontSize: 13, color: colors.textSecondary, textAlign: "center" },
  docCard: { backgroundColor: "white", borderRadius: 14, padding: 14, marginHorizontal: 16, marginBottom: 10, flexDirection: "row", alignItems: "center", gap: 12 },
  fileIconBox: { width: 48, height: 48, borderRadius: 12, justifyContent: "center", alignItems: "center" },
  fileIconText: { fontSize: 11, fontWeight: "800" },
  docInfo: { flex: 1 },
  docName: { fontSize: 14, fontWeight: "700", color: colors.text, marginBottom: 2 },
  docDesc: { fontSize: 12, color: colors.textSecondary, marginBottom: 2 },
  docMeta: { fontSize: 11, color: colors.textSecondary },
  openText: { fontSize: 13, fontWeight: "700", color: colors.tint },
  // sits above the floating tab bar
  fab: { position: "absolute", bottom: 104, left: 16, right: 16 },
  fabBtn: { backgroundColor: colors.charcoal, borderRadius: 14, padding: 16, alignItems: "center" },
  fabText: { color: "white", fontSize: 15, fontWeight: "700" },
})