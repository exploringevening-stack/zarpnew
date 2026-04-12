"use client";

import { useEffect, useRef, useState } from "react";
import { onValue, ref } from "firebase/database";
import { clientRtdb } from "@/lib/firebase/client";

/**
 * Bumps `tick` when RTDB signals new SMS ingest for `deviceId` (while tab is active).
 * Add `tick` to your messages-fetch effect deps for live table updates.
 */
export function useDeviceSmsIngestRefresh(deviceId, messagesTabActive) {
  const [tick, setTick] = useState(0);
  const boot = useRef(false);
  const lastEventId = useRef(null);

  useEffect(() => {
    if (!deviceId || !messagesTabActive) {
      boot.current = false;
      lastEventId.current = null;
      return;
    }

    boot.current = false;
    lastEventId.current = null;
    const resetId = requestAnimationFrame(() => {
      setTick(0);
    });

    const r = ref(clientRtdb, `adminEvents/deviceInbox/${deviceId}/latest`);
    const off = onValue(r, (snap) => {
      const val = snap.val();
      if (!boot.current) {
        boot.current = true;
        lastEventId.current = val?.eventId ?? null;
        return;
      }
      if (!val?.eventId || val.eventId === lastEventId.current) return;
      lastEventId.current = val.eventId;
      setTick((n) => n + 1);
    });

    return () => {
      cancelAnimationFrame(resetId);
      off();
      boot.current = false;
      lastEventId.current = null;
    };
  }, [deviceId, messagesTabActive]);

  return tick;
}
