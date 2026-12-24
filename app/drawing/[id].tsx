import { useLocalSearchParams, useRouter } from "expo-router"
import { View, ActivityIndicator } from "react-native"
import { useAuth } from "@/lib/auth"
import { colors } from "@/lib/theme"
import ViewerWebView from "@/components/ViewerWebView"

// One sheet in the drawing viewer (zoom, markups, measuring, pins, versions). Works offline
// once the project's drawings have been downloaded.
export default function DrawingViewerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { token } = useAuth()
  const router = useRouter()
  if (!token || !id) return <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.background }}><ActivityIndicator color={colors.tint} /></View>
  return <ViewerWebView path={`/viewer/drawings/${id}`} token={token} onClose={() => router.back()} />
}
