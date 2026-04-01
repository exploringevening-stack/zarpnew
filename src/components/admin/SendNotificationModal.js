"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";

export function SendNotificationModal({ open, deviceIds, onClose, onSent }) {
  const titleId = useId();
  const closeBtnRef = useRef(null);
  const [notifyTitle, setNotifyTitle] = useState("");
  const [notifyText, setNotifyText] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [uploading, setUploading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) {
      setNotifyTitle("");
      setNotifyText("");
      setImageUrl("");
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

  const onPickImage = useCallback(async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploading(true);
    setError("");
    try {
      const fd = new FormData();
      fd.set("file", file);
      const res = await fetch("/api/upload/image", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Upload failed");
        return;
      }
      setImageUrl(data.url || "");
    } finally {
      setUploading(false);
    }
  }, []);

  async function onSubmit(e) {
    e.preventDefault();
    const text = notifyText.trim();
    if (!deviceIds.length || !text) {
      setError("Message text is required.");
      return;
    }
    setSending(true);
    setError("");
    try {
      const res = await fetch("/api/messages/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          deviceIds,
          ...(notifyTitle.trim() ? { title: notifyTitle.trim() } : {}),
          content: text,
          ...(imageUrl.trim() ? { imageUrl: imageUrl.trim() } : {}),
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
            ? `Dashboard signal ok. Push: ${fcm.sent} sent, ${fcm.failed} failed — ${failedParts.join("; ")}`
            : `Dashboard signal ok. Push failed for every device — ${failedParts.join("; ")}`,
        );
        return;
      }
      onSent?.();
      onClose();
    } finally {
      setSending(false);
    }
  }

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
          Send notification
        </h2>
        <p className="mt-1 text-sm text-zinc-600">
          Sending to {n} user{n === 1 ? "" : "s"}
        </p>

        <form onSubmit={onSubmit} className="mt-4 grid gap-3">
          <label className="grid gap-1 text-sm">
            <span>Title</span>
            <input
              type="text"
              className="rounded-md border border-zinc-300 bg-white px-3 py-2"
              maxLength={120}
              placeholder="Admin message"
              value={notifyTitle}
              onChange={(e) => setNotifyTitle(e.target.value)}
            />
            <span className="text-xs text-zinc-500">
              Leave blank to use “Admin message”
            </span>
          </label>

          <label className="grid gap-1 text-sm">
            <span>Message</span>
            <textarea
              className="min-h-28 rounded-md border border-zinc-300 bg-white px-3 py-2"
              maxLength={500}
              required
              value={notifyText}
              onChange={(e) => setNotifyText(e.target.value)}
            />
          </label>

          <div className="flex flex-wrap gap-3">
            <label className="grid gap-1 text-sm">
              <span>Image file</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/gif,image/webp"
                disabled={uploading}
                onChange={onPickImage}
                className="max-w-full text-xs"
              />
            </label>
            <label className="grid min-w-[12rem] flex-1 gap-1 text-sm">
              <span>Image URL</span>
              <input
                type="url"
                className="rounded-md border border-zinc-300 px-3 py-2"
                placeholder="https://..."
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
              />
            </label>
          </div>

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
              disabled={sending || !notifyText.trim()}
              className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              {sending ? "Sending…" : "Send"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
