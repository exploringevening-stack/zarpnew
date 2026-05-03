export const PRESENCE_ONLINE_WINDOW_MS = 60_000;

/**
 * @param {unknown} lastSeen
 * @returns {number|null}
 */
export function parseLastSeenMs(lastSeen) {
  if (typeof lastSeen === "number" && Number.isFinite(lastSeen)) return lastSeen;
  if (typeof lastSeen === "string") {
    const n = Number(lastSeen);
    if (Number.isFinite(n)) return n;
    const d = Date.parse(lastSeen);
    if (Number.isFinite(d)) return d;
  }
  if (lastSeen instanceof Date && Number.isFinite(lastSeen.getTime())) return lastSeen.getTime();
  return null;
}

/**
 * @param {any} entry
 * @param {number} [nowMs]
 * @returns {boolean}
 */
export function isOnlineFromPresenceEntry(entry, nowMs = Date.now()) {
  const lastSeenMs = parseLastSeenMs(entry?.lastSeen);
  if (lastSeenMs == null) return false;
  return nowMs - lastSeenMs <= PRESENCE_ONLINE_WINDOW_MS;
}

/**
 * @param {Record<string, any>} presenceMap
 * @param {number} [nowMs]
 * @returns {number}
 */
export function countOnlineFromPresenceMap(presenceMap, nowMs = Date.now()) {
  let n = 0;
  for (const key of Object.keys(presenceMap ?? {})) {
    if (isOnlineFromPresenceEntry(presenceMap[key], nowMs)) n += 1;
  }
  return n;
}

