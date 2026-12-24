import { useLocalSearchParams, useRouter, useFocusEffect } from "expo-router"
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, TextInput, RefreshControl, useWindowDimensions } from "react-native"
import { Image } from "expo-image"
import { useCallback, useEffect, useMemo, useState } from "react"
import { Ionicons } from "@expo/vector-icons"
import { useAuth } from "@/lib/auth"
import AsyncStorage from "@react-native-async-storage/async-storage"
import { loadCached } from "@/lib/cache"
import { offlineKey } from "@/lib/drawingsOffline"
import { colors } from "@/lib/theme"

// Plan sheets for a project, grouped by discipline (like Fieldwire). Tapping a sheet
// opens the full viewer with markups. Upload plan sets on the website.

type Sheet = {
  id: string; number: string; title: string; discipline: string; archived: boolean; openMarkups: number
  current: { id: string; versionNo: number; revision: string; thumb: string | null } | null
}

const ORDER = ["General", "Civil", "Landscape", "Structural", "Architectural", "Interiors", "Fire Protection", "Plumbing", "Mechanical", "Electrical", "Telecom", "Equipment", "Other"]
const revLabel = (v: { versionNo: number; revision: string }) => (v.revision ? `Rev ${v.revision.replace(/^rev\.?\s*/i, "")}` : `v${v.versionNo}`)

export default function DrawingsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { token, user } = useAuth()
  const router = useRouter()
  const { width } = useWindowDimensions()
  const [sheets, setSheets] = useState<Sheet[]>([])
  const [projectName, setProjectName] = useState("")
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState("")
  const [q, setQ] = useState("")
  const [discipline, setDiscipline] = useState("All")
  const [fromCache, setFromCache] = useState(false)
  const [offline, setOffline] = useState<{ at: number; sheets: number; total: number } | null>(null)

  // The saved copy shows at once (and with no signal); a fresh copy replaces it when it arrives.
  const load = useCallback(async () => {
    const fresh = await loadCached(`/api/drawings?projectId=${id}`, token, (data, cached) => {
      if (data?.error && !data?.drawings) { if (!cached) setError(data.error); return }
      setSheets((data.drawings || []).filter((d: Sheet) => !d.archived))
      setProjectName(data.project?.name || "")
      setFromCache(cached)
      setError("")
      setLoading(false)
    })
    if (!fresh) setFromCache(true)
    setLoading(false)
    setRefreshing(false)
  }, [id, token])

  useFocusEffect(useCallback(() => {
    if (!id) return
    AsyncStorage.getItem(offlineKey(user?.id, id)).then(v => setOffline(v ? JSON.parse(v) : null)).catch(() => {})
  }, [id, user?.id]))

  useEffect(() => { if (token && id) load() }, [token, id, load])

  const disciplines = useMemo(() => ORDER.filter(d => sheets.some(s => s.discipline === d)), [sheets])
  const groups = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const list = sheets.filter(s => (discipline === "All" || s.discipline === discipline) && (!needle || s.number.toLowerCase().includes(needle) || s.title.toLowerCase().includes(needle)))
    const by = new Map<string, Sheet[]>()
    list.forEach(s => by.set(s.discipline, [...(by.get(s.discipline) || []), s]))
    return [...by.entries()].sort((a, b) => ORDER.indexOf(a[0]) - ORDER.indexOf(b[0]))
  }, [sheets, q, discipline])

  const columns = width >= 1000 ? 5 : width >= 700 ? 4 : 2
  const cardWidth = (width - 32 - (columns - 1) * 12) / columns

  if (loading) return <View style={styles.center}><ActivityIndicator color={colors.tint} /></View>

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.headerBack} accessibilityLabel="Back">
          <Ionicons name="chevron-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Drawings</Text>
          <Text style={styles.headerSub} numberOfLines={1}>{projectName}{projectName ? " · " : ""}{sheets.length} sheet{sheets.length === 1 ? "" : "s"}</Text>
        </View>
      </View>

      <View style={styles.searchWrap}>
        <Ionicons name="search" size={16} color={colors.chevron} />
        <TextInput value={q} onChangeText={setQ} placeholder="Search sheet number or title" placeholderTextColor={colors.chevron} style={styles.searchInput} autoCorrect={false} />
      </View>

      <View style={styles.offlineRow}>
        <Ionicons name={offline ? "cloud-done-outline" : "cloud-download-outline"} size={18} color={offline ? colors.success : colors.textSecondary} />
        <Text style={styles.offlineText} numberOfLines={2}>
          {fromCache && !sheets.length ? "No signal and nothing saved yet." : fromCache ? "No signal: showing saved sheets. " : ""}
          {offline ? `Saved for offline ${new Date(offline.at).toLocaleDateString("en-US", { month: "short", day: "numeric" })} (${offline.sheets} sheets)` : "Not saved for offline yet"}
        </Text>
        {!!sheets.length && !fromCache && (
          <TouchableOpacity onPress={() => router.push({ pathname: "/offline/[projectId]", params: { projectId: id } } as any)} style={styles.offlineBtn}>
            <Text style={styles.offlineBtnText}>{offline ? "Update" : "Download"}</Text>
          </TouchableOpacity>
        )}
      </View>

      {disciplines.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8, paddingBottom: 8 }}>
          {["All", ...disciplines].map(d => (
            <TouchableOpacity key={d} onPress={() => setDiscipline(d)} style={[styles.chip, discipline === d && styles.chipOn]}>
              <Text style={[styles.chipText, discipline === d && styles.chipTextOn]}>{d}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}

      <ScrollView contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load() }} tintColor={colors.tint} />}>
        {!!error && <Text style={styles.error}>{error}</Text>}
        {!error && !sheets.length && (
          <View style={styles.empty}>
            <Ionicons name="layers-outline" size={40} color={colors.accent} />
            <Text style={styles.emptyTitle}>No drawings yet</Text>
            <Text style={styles.emptyText}>Upload a PDF plan set on the website under the project&apos;s Drawings. Each page becomes a sheet here.</Text>
          </View>
        )}
        {groups.map(([disc, list]) => (
          <View key={disc} style={{ marginBottom: 18 }}>
            <Text style={styles.groupTitle}>{disc} <Text style={styles.groupCount}>{list.length}</Text></Text>
            <View style={styles.grid}>
              {list.map(s => (
                <TouchableOpacity key={s.id} activeOpacity={0.8} style={[styles.card, { width: cardWidth }]}
                  onPress={() => router.push({ pathname: "/drawing/[id]", params: { id: s.id } } as any)}>
                  <View style={styles.thumbWrap}>
                    {s.current?.thumb
                      ? <Image source={{ uri: s.current.thumb, cacheKey: `sheet-thumb-${s.current.id}` }} style={styles.thumb} contentFit="contain" transition={150} cachePolicy="memory-disk" recyclingKey={s.id} />
                      : <Ionicons name="document-outline" size={28} color={colors.chevron} />}
                    {s.openMarkups > 0 && <View style={styles.countBadge}><Text style={styles.countText}>{s.openMarkups}</Text></View>}
                  </View>
                  <View style={styles.cardBody}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      <Text style={styles.number} numberOfLines={1}>{s.number}</Text>
                      {s.current && <Text style={styles.rev}>{revLabel(s.current)}</Text>}
                    </View>
                    <Text style={styles.title} numberOfLines={1}>{s.title || "Untitled"}</Text>
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        ))}
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: colors.background },
  header: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingTop: 60, paddingBottom: 8 },
  headerBack: { padding: 4 },
  headerTitle: { fontSize: 18, fontWeight: "700", color: colors.text },
  headerSub: { fontSize: 15, color: colors.textSecondary, marginTop: 2 },
  searchWrap: { flexDirection: "row", alignItems: "center", gap: 8, marginHorizontal: 16, marginVertical: 8, backgroundColor: "white", borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10 },
  searchInput: { flex: 1, fontSize: 14, color: colors.text, padding: 0 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 99, backgroundColor: "white" },
  chipOn: { backgroundColor: colors.charcoal },
  chipText: { fontSize: 13, fontWeight: "600", color: colors.textSecondary },
  chipTextOn: { color: "white" },
  scrollContent: { padding: 16, paddingTop: 8, paddingBottom: 60 },
  groupTitle: { fontSize: 14, fontWeight: "700", color: colors.text, marginBottom: 8 },
  groupCount: { fontWeight: "500", color: colors.textSecondary },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  card: { backgroundColor: "white", borderRadius: 12, overflow: "hidden" },
  thumbWrap: { aspectRatio: 4 / 3, backgroundColor: "#F7F6F2", alignItems: "center", justifyContent: "center", borderBottomWidth: 1, borderBottomColor: colors.separator },
  thumb: { width: "92%", height: "92%" },
  countBadge: { position: "absolute", top: 6, right: 6, backgroundColor: "#DC2626", borderRadius: 10, paddingHorizontal: 6, paddingVertical: 1 },
  countText: { color: "white", fontSize: 11, fontWeight: "700" },
  cardBody: { padding: 10 },
  number: { fontSize: 14, fontWeight: "700", color: colors.text, flexShrink: 1 },
  rev: { fontSize: 11, color: colors.textSecondary, backgroundColor: colors.fillSubtle, borderRadius: 5, paddingHorizontal: 5, overflow: "hidden" },
  title: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  error: { color: colors.danger, fontSize: 14, padding: 12 },
  offlineRow: { flexDirection: "row", alignItems: "center", gap: 8, marginHorizontal: 16, marginBottom: 8, backgroundColor: "white", borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 },
  offlineText: { flex: 1, fontSize: 13, color: colors.textSecondary },
  offlineBtn: { backgroundColor: colors.charcoal, borderRadius: 99, paddingHorizontal: 12, paddingVertical: 6 },
  offlineBtnText: { color: "white", fontSize: 13, fontWeight: "600" },
  empty: { alignItems: "center", padding: 40, gap: 8 },
  emptyTitle: { fontSize: 17, fontWeight: "700", color: colors.text },
  emptyText: { fontSize: 14, color: colors.textSecondary, textAlign: "center", lineHeight: 20 },
})
