import { Alert, Linking } from "react-native"
import type { Router } from "expo-router"
import { API_URL } from "@/lib/api"
import { openPhotoViewer, GalleryPhoto } from "@/lib/photoGallery"

// Documents and invoices kept in BuildTrack's AWS storage are private. To open one,
// the app asks the server, which checks this person may see it and answers with a
// link that works for a few minutes. Other addresses (Cloudinary, websites) are used as-is.

const STORED_FILE = /^https:\/\/[^/]+\.s3[.-][^/]*amazonaws\.com\//i

export function isStoredFile(url: string | null | undefined): boolean {
  return !!url && STORED_FILE.test(url)
}

/** A link to the file that can be opened right now. */
export async function openableFileUrl(url: string, token: string | null | undefined): Promise<string> {
  if (!isStoredFile(url)) return url
  const res = await fetch(`${API_URL}/api/mobile/files?url=${encodeURIComponent(url)}`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok || !data.url) throw new Error(data.error || `HTTP ${res.status}`)
  return data.url
}

/** Open a file in the browser (or the app that handles it). */
export async function openFile(url: string | null | undefined, token: string | null | undefined) {
  if (!url) return
  try {
    await Linking.openURL(await openableFileUrl(url, token))
  } catch (e) {
    Alert.alert("Couldn't open file", "Check your connection and try again.")
  }
}

type DocLike = { id: string; fileUrl: string; name?: string | null; mimeType?: string | null; projectId?: string | null; createdAt?: string | null }

export function isImageDocument(doc: { mimeType?: string | null } | null | undefined): boolean {
  return !!doc?.mimeType && doc.mimeType.startsWith("image/")
}

/** Open an image document full screen, able to swipe through the other images in the same list. */
export async function viewImageDocuments(router: Router, docs: DocLike[], tapped: DocLike, token: string | null | undefined) {
  const images = docs.filter(isImageDocument)
  const start = Math.max(0, images.findIndex(d => d.id === tapped.id))
  try {
    const photos: GalleryPhoto[] = await Promise.all(images.map(async doc => ({
      id: doc.id,
      url: await openableFileUrl(doc.fileUrl, token),
      caption: doc.name || null,
      uploadedAt: doc.createdAt || null,
    })))
    openPhotoViewer(router, tapped.projectId || "documents", photos, start, { readOnly: true })
  } catch (e) {
    Alert.alert("Couldn't open image", "Check your connection and try again.")
  }
}
