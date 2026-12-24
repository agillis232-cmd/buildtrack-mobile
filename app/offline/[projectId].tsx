import { useLocalSearchParams, useRouter } from "expo-router"
import { View, ActivityIndicator } from "react-native"
import AsyncStorage from "@react-native-async-storage/async-storage"
import { useAuth } from "@/lib/auth"
import { colors } from "@/lib/theme"
import ViewerWebView from "@/components/ViewerWebView"
import { offlineKey } from "@/lib/drawingsOffline"

// Saves every current sheet of a project on the device (done by the viewer page itself, so the
// viewer can open them without signal later).
export default function OfflineDownloadScreen() {
  const { projectId } = useLocalSearchParams<{ projectId: string }>()
  const { token, user } = useAuth()
  const router = useRouter()
  if (!token || !projectId) return <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.background }}><ActivityIndicator color={colors.tint} /></View>
  return (
    <ViewerWebView
      path={`/viewer/offline?project=${projectId}`}
      token={token}
      onClose={() => router.back()}
      onMessage={msg => {
        if (msg.type === "offline-done") {
          AsyncStorage.setItem(offlineKey(user?.id, projectId), JSON.stringify({ at: msg.at, sheets: msg.sheets, total: msg.total })).catch(() => {})
        }
      }}
    />
  )
}
