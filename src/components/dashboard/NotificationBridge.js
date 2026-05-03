"use client";

import { useEffect, useRef, useState } from "react";
import { get, onChildAdded, onValue, ref } from "firebase/database";
import { clientRtdb } from "@/lib/firebase/client";
import { isOnlineFromPresenceEntry } from "@/lib/presence-status";

const NOTIFY_PREF_KEY = "admin_notify_enabled";
const TOAST_MS = 4000;

function shouldNotifyNative() {
  if (typeof Notification === "undefined") return false;
  if (Notification.permission !== "granted") return false;
  if (typeof window === "undefined") return false;
  return localStorage.getItem(NOTIFY_PREF_KEY) === "1";
}

function pushAlert(title, body) {
  if (typeof document === "undefined") return;
  window.dispatchEvent(
    new CustomEvent("admin-toast", {
      detail: { title, body },
    }),
  );
  if (shouldNotifyNative()) {
    if (document.visibilityState === "hidden") {
      new Notification(title, { body });
    }
  }
}

function subscribeNewChildPaths(rtdbPath, onNew) {
  const r = ref(clientRtdb, rtdbPath);
  let unsub = () => {};
  void get(r).then((snap) => {
    snap.forEach((child) => {
      if (child.key) onNew.seen.add(child.key);
    });
    unsub = onChildAdded(r, (childSnap) => {
      const key = childSnap.key;
      if (!key || onNew.seen.has(key)) return;
      onNew.seen.add(key);
      onNew.fn(key, childSnap.val());
    });
  });
  return () => unsub();
}

export function NotificationBridge() {
  const [toast, setToast] = useState(null);
  const seenReg = useRef(new Set());
  const msgBoot = useRef(false);
  const lastMsgEventId = useRef(null);
  const presenceBoot = useRef(false);
  const prevPresence = useRef({});

  useEffect(() => {
    function onToast(e) {
      const { title, body } = e.detail || {};
      setToast({ title, body });
      setTimeout(() => setToast(null), TOAST_MS);
    }
    window.addEventListener("admin-toast", onToast);
    return () => window.removeEventListener("admin-toast", onToast);
  }, []);

  useEffect(() => {
    const r = ref(clientRtdb, "adminEvents/messages/latest");
    const unsub = onValue(r, (snap) => {
      const val = snap.val();
      if (!msgBoot.current) {
        msgBoot.current = true;
        lastMsgEventId.current = val?.eventId ?? null;
        return;
      }
      if (!val?.eventId || val.eventId === lastMsgEventId.current) return;
      lastMsgEventId.current = val.eventId;
      const preview = val.content?.slice(0, 120) || "New message";
      const n = Array.isArray(val.deviceIds) ? val.deviceIds.length : 0;
      const body = n > 1 ? `${preview} · ${n} devices` : preview;
      const toastTitle = val.title?.trim() || "New message";
      pushAlert(toastTitle, body);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    return subscribeNewChildPaths("adminEvents/registrations", {
      seen: seenReg.current,
      fn(_key, val) {
        pushAlert(val?.title || "New device registered", val?.body || val?.deviceId || "Registered");
      },
    });
  }, []);

  useEffect(() => {
    const r = ref(clientRtdb, "presence");
    const unsub = onValue(r, (snap) => {
      const val = snap.val() || {};
      const nowMs = Date.now();
      if (!presenceBoot.current) {
        prevPresence.current = val;
        presenceBoot.current = true;
        return;
      }
      for (const deviceId of Object.keys(val)) {
        const next = val[deviceId];
        const prev = prevPresence.current[deviceId];
        const nextOnline = isOnlineFromPresenceEntry(next, nowMs);
        const prevOnline = isOnlineFromPresenceEntry(prev, nowMs);
        if (prev && nextOnline && !prevOnline) {
          pushAlert("Device online", deviceId);
        }
      }
      prevPresence.current = val;
    });
    return () => unsub();
  }, []);

  if (!toast) return null;
  return (
    <div
      className="pointer-events-none fixed bottom-4 right-4 z-50 max-w-sm rounded-lg border border-zinc-200 bg-white p-3 shadow-lg"
      role="status"
    >
      <p className="text-sm font-medium text-zinc-900">{toast.title}</p>
      {toast.body ? <p className="mt-1 text-xs text-zinc-600">{toast.body}</p> : null}
    </div>
  );
}
