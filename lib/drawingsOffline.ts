/** AsyncStorage key for "when this project's drawings were last saved for offline". */
export const offlineKey = (userId: string | undefined, projectId: string) => `offline-drawings:${userId || "anon"}:${projectId}`
