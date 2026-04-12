"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";

export function SendSmsModal({ open, deviceIds, onClose, onSent }) {
  const titleId = useId();
  const closeBtnRef = useRef(null);
  const [to, setTo] = useState("");
  const [smsBody, setSmsBody] = useState("");
  const [simSlot, setSimSlot] = useState(
    /** @type {"" | "1" | "2"} */ (""),
  );
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) {
      setTo("");
      setSmsBody("");
      setSimSlot("");
      setError("");
      return;
    }
    closeBtnRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onKey(e) {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const onSubmit = useCallback(
    async (e) => {
      e.preventDefault();
      const dest = to.trim();
      const text = smsBody.trim();
      if (!deviceIds.length || !dest || !text) {
        setError("Destination number and message are required.");
        return;
      }
      setSending(true);
      setError("");
      try {
        const res = await fetch("/api/messages/send-sms", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            deviceIds,
            to: dest,
            body: text,
            ...(simSlot === "1" || simSlot === "2"
              ? { simSlot: simSlot === "1" ? 1 : 2 }
              : {}),
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(typeof data.error === "string" ? data.error : JSON.stringify(data.error ?? {}));
          return;
        }
        const fcm = data.fcm;
        if (fcm?.failed > 0) {
          const failedParts = (fcm.results ?? [])
            .filter((r) => !r.ok)
            .map((r) => `${r.deviceId}: ${r.error ?? "error"}`);
          setError(
            fcm.sent > 0
              ? `FCM: ${fcm.sent} sent, ${fcm.failed} failed — ${failedParts.join("; ")}`
              : `FCM failed for every device — ${failedParts.join("; ")}`,
          );
          return;
        }
        onSent?.();
        onClose();
      } finally {
        setSending(false);
      }
    },
    [deviceIds, onClose, onSent, simSlot, smsBody, to],
  );

  if (!open) return null;

  const n = deviceIds.length;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-xl border border-zinc-200 bg-white p-5 shadow-lg"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <h2 id={titleId} className="text-lg font-semibold text-zinc-900">
          Send SMS via device SIM
        </h2>
        <p className="mt-1 text-sm text-zinc-600">
          Delivers a data command to {n} device{n === 1 ? "" : "s"}; the app sends the SMS from the phone.
        </p>
        <p className="mt-2 text-xs text-zinc-500">
          SIM 1 / SIM 2 match the device&apos;s slot order (same as your Telephony logs). Default uses the system
          default subscription.
        </p>

        <form onSubmit={onSubmit} className="mt-4 grid gap-3">
          <label className="grid gap-1 text-sm">
            <span>Send from</span>
            <select
              className="rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm"
              value={simSlot}
              onChange={(e) => setSimSlot(e.target.value)}
            >
              <option value="">Default (system)</option>
              <option value="1">SIM 1</option>
              <option value="2">SIM 2</option>
            </select>
          </label>

          <label className="grid gap-1 text-sm">
            <span>To (destination number)</span>
            <input
              type="tel"
              autoComplete="tel"
              className="rounded-md border border-zinc-300 bg-white px-3 py-2 font-mono text-sm"
              maxLength={32}
              placeholder="+1…"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              required
            />
          </label>

          <label className="grid gap-1 text-sm">
            <span>Message</span>
            <textarea
              className="min-h-28 rounded-md border border-zinc-300 bg-white px-3 py-2"
              maxLength={640}
              required
              value={smsBody}
              onChange={(e) => setSmsBody(e.target.value)}
            />
            <span className="text-xs text-zinc-500">{smsBody.length} / 640</span>
          </label>

          {error ? <p className="text-sm text-red-600">{error}</p> : null}

          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <button
              ref={closeBtnRef}
              type="button"
              className="rounded-md border border-zinc-300 px-4 py-2 text-sm"
              onClick={onClose}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={sending || !to.trim() || !smsBody.trim()}
              className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              {sending ? "Sending…" : "Send SMS command"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
