import { View, ActivityIndicator, StyleSheet, Linking, Text, TouchableOpacity, Platform } from "react-native"
import { WebView } from "react-native-webview"
import { useState } from "react"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { API_URL } from "@/lib/api"
import { colors } from "@/lib/theme"

// The website's drawing viewer, shown inside the app with the app's sign-in. It only ever opens
// our own site (anything else goes to the phone's browser), so the sign-in token stays inside
// BuildTrack. buildtrackpro.app is an "app-bound domain" (app.json → WKAppBoundDomains), which
// lets the viewer keep drawings on the device for offline use.

export default function ViewerWebView({ path, token, onMessage, onClose }: {
  path: string
  token: string
  onMessage?: (msg: any) => void
  onClose: () => void
}) {
  const insets = useSafeAreaInsets()
  const [failed, setFailed] = useState(false)
  const [key, setKey] = useState(0)
  const inject = `window.__BT_TOKEN = ${JSON.stringify(token)}; true;`

  if (failed) {
    return (
      <View style={[styles.center, { paddingTop: insets.top }]}>
        <Text style={styles.failText}>Couldn&apos;t open this. If you have no signal, download the project&apos;s drawings for offline first.</Text>
        <TouchableOpacity onPress={() => { setFailed(false); setKey(k => k + 1) }} style={styles.btn}><Text style={styles.btnText}>Try again</Text></TouchableOpacity>
        <TouchableOpacity onPress={onClose}><Text style={styles.link}>Go back</Text></TouchableOpacity>
      </View>
    )
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <WebView
        key={key}
        source={{ uri: `${API_URL}${path}` }}
        injectedJavaScriptBeforeContentLoaded={inject}
        injectedJavaScriptBeforeContentLoadedForMainFrameOnly
        originWhitelist={[API_URL]}
        limitsNavigationsToAppBoundDomains={Platform.OS === "ios"}
        onShouldStartLoadWithRequest={(req: { url: string }) => {
          if (req.url.startsWith(API_URL) || req.url === "about:blank") return true
          Linking.openURL(req.url).catch(() => {})
          return false
        }}
        onMessage={(e: { nativeEvent: { data: string } }) => {
          try {
            const msg = JSON.parse(e.nativeEvent.data)
            if (msg.type === "close") onClose()
            else onMessage?.(msg)
          } catch { /* not ours */ }
        }}
        onError={() => setFailed(true)}
        onHttpError={(e: { nativeEvent: { statusCode: number } }) => { if (e.nativeEvent.statusCode >= 500) setFailed(true) }}
        startInLoadingState
        renderLoading={() => <View style={styles.loading}><ActivityIndicator color={colors.tint} /></View>}
        javaScriptEnabled
        domStorageEnabled
        cacheEnabled
        allowsInlineMediaPlayback
        allowsBackForwardNavigationGestures={false}
        bounces={false}
        overScrollMode="never"
        setSupportMultipleWindows={false}
        style={{ flex: 1, backgroundColor: colors.background }}
      />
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
