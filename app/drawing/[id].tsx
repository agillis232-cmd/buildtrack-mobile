import { useLocalSearchParams, useRouter } from "expo-router"
import { View, ActivityIndicator, StyleSheet, Linking, Text, TouchableOpacity } from "react-native"
import { WebView } from "react-native-webview"
import { useState } from "react"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { useAuth } from "@/lib/auth"
import { API_URL } from "@/lib/api"
import { colors } from "@/lib/theme"

// The sheet viewer (zoom, markups, measuring, versions) is the same one the website uses.
// It runs inside the app with the app's sign-in, and only ever on our own site: any other
// address opens in the phone's browser, so the sign-in token never leaves BuildTrack.

export default function DrawingViewerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { token } = useAuth()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const [failed, setFailed] = useState(false)
  const [key, setKey] = useState(0)

  if (!token || !id) return <View style={styles.center}><ActivityIndicator color={colors.tint} /></View>

  const inject = `window.__BT_TOKEN = ${JSON.stringify(token)}; true;`

  return (
    <View style={[styles.container, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      {failed ? (
        <View style={styles.center}>
          <Text style={styles.failText}>Couldn&apos;t open the sheet. Check your connection and try again.</Text>
          <TouchableOpacity onPress={() => { setFailed(false); setKey(k => k + 1) }} style={styles.btn}><Text style={styles.btnText}>Try again</Text></TouchableOpacity>
          <TouchableOpacity onPress={() => router.back()}><Text style={styles.link}>Go back</Text></TouchableOpacity>
        </View>
      ) : (
        <WebView
          key={key}
          source={{ uri: `${API_URL}/viewer/drawings/${id}` }}
          injectedJavaScriptBeforeContentLoaded={inject}
          injectedJavaScriptBeforeContentLoadedForMainFrameOnly
          originWhitelist={[API_URL]}
          onShouldStartLoadWithRequest={(req: { url: string }) => {
            if (req.url.startsWith(API_URL) || req.url === "about:blank") return true
            Linking.openURL(req.url).catch(() => {})
            return false
          }}
          onMessage={(e: { nativeEvent: { data: string } }) => {
            try {
              const msg = JSON.parse(e.nativeEvent.data)
              if (msg.type === "close") router.back()
            } catch { /* not ours */ }
          }}
          onError={() => setFailed(true)}
          onHttpError={(e: { nativeEvent: { statusCode: number } }) => { if (e.nativeEvent.statusCode >= 500) setFailed(true) }}
          startInLoadingState
          renderLoading={() => <View style={styles.loading}><ActivityIndicator color={colors.tint} /></View>}
          javaScriptEnabled
          domStorageEnabled
          allowsBackForwardNavigationGestures={false}
          bounces={false}
          overScrollMode="never"
          setSupportMultipleWindows={false}
          style={{ flex: 1, backgroundColor: colors.background }}
        />
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "white" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 14, padding: 24, backgroundColor: colors.background },
  loading: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center", backgroundColor: colors.background },
  failText: { fontSize: 15, color: colors.textSecondary, textAlign: "center" },
  btn: { backgroundColor: colors.charcoal, borderRadius: 10, paddingHorizontal: 18, paddingVertical: 10 },
  btnText: { color: "white", fontWeight: "600" },
  link: { color: colors.tint, fontWeight: "600" },
})
