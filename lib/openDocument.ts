import { Linking, Alert, Platform } from "react-native"
import { openableFileUrl } from "@/lib/files"

// The link is fetched when an option is chosen: private files get a link that only works for a few minutes.
async function withLink(fileUrl: string, token: string | null | undefined, use: (url: string) => Promise<unknown>) {
  let url: string
  try {
    url = await openableFileUrl(fileUrl, token)
  } catch (e) {
    Alert.alert("Couldn't open file", "Check your connection and try again.")
    return
  }
  await use(url)
}

function offerBluebeamDownload() {
  Alert.alert(
    "Bluebeam Not Installed",
    "Would you like to download Bluebeam Cloud?",
    [
      {
        text: "Download",
        onPress: () => {
          if (Platform.OS === "ios") {
            Linking.openURL("https://apps.apple.com/us/app/bluebeam-cloud/id1479484276")
          } else {
            Linking.openURL("https://play.google.com/store/apps/details?id=com.bluebeam.revu")
          }
        }
      },
      { text: "Cancel", style: "cancel" }
    ]
  )
}

export function openDocument(fileUrl: string, mimeType: string, token?: string | null) {
  const isPDF = mimeType?.includes("pdf")

  if (!isPDF) {
    withLink(fileUrl, token, url => Linking.openURL(url))
    return
  }

  Alert.alert(
    "Open PDF",
    "How would you like to open this file?",
    [
      {
        text: "Bluebeam Cloud",
        onPress: () => withLink(fileUrl, token, async url => {
          const encodedUrl = encodeURIComponent(url)
          await Linking.openURL(`bluebeamcloud://open?url=${encodedUrl}`).catch(() =>
            Linking.openURL(`bluebeam://open?url=${encodedUrl}`).catch(offerBluebeamDownload)
          )
        })
      },
      {
        text: "Open in Browser",
        onPress: () => withLink(fileUrl, token, url => Linking.openURL(url))
      },
      { text: "Cancel", style: "cancel" }
    ]
  )
}
