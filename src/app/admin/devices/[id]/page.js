"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { onValue, ref } from "firebase/database";
import { clientRtdb } from "@/lib/firebase/client";
import { useDeviceSmsIngestRefresh } from "@/lib/hooks/useDeviceSmsIngestRefresh";
import {
  DEVICE_SETTINGS_KEYS,
  DEVICE_SETTINGS_LABELS,
  mergeDeviceSettings,
} from "@/lib/schemas";
import { SendSmsModal } from "@/components/admin/SendSmsModal";

const TABS = /** @type {const} */ ([
  { id: "details", label: "Details" },
  { id: "messages", label: "Messages" },
  { id: "phones", label: "Phone numbers" },
  { id: "calls", label: "Calls" },
  { id: "controls", label: "Device controls" },
]);

const MESSAGES_PAGE_SIZE = 20;
const PHONES_PAGE_SIZE = 20;

function messageTypeLabel(channel) {
  if (channel === "sms_inbound") return "SMS";
  return "Admin";
}

function DeviceControlSwitch({ settingKey, checked, onChange, label }) {
  const id = `device-setting-${settingKey}`;
  return (
    <label
      htmlFor={id}
      className="flex cursor-pointer items-center justify-between gap-4 rounded-lg border border-zinc-200 bg-white p-3"
    >
      <span className="text-sm text-zinc-900">{label}</span>
      <span className="relative inline-block h-8 w-14 shrink-0 align-middle">
        <input
          id={id}
          type="checkbox"
          role="switch"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="peer sr-only"
        />
        <span
          className="absolute inset-0 rounded-full bg-zinc-300 transition-colors peer-checked:bg-emerald-600 peer-focus-visible:ring-2 peer-focus-visible:ring-zinc-400 peer-focus-visible:ring-offset-2"
          aria-hidden
        />
        <span
          className="absolute left-1 top-1 z-10 h-6 w-6 rounded-full bg-white shadow transition-transform duration-200 ease-out will-change-transform peer-checked:translate-x-6"
          aria-hidden
        />
      </span>
    </label>
  );
}

function formatDate(v) {
  if (v == null) return "—";
  try {
    const d = v instanceof Date ? v : new Date(v);
    if (Number.isNaN(d.getTime())) return String(v);
    return d.toLocaleString();
  } catch {
    return String(v);
  }
}

function TelephonyProfileSection({ profile, onRefresh }) {
  const subs = profile?.subscriptions;
  if (!profile || !Array.isArray(subs) || subs.length === 0) {
    return (
      <div>
        <p className="text-xs font-medium uppercase text-zinc-500">Telephony / carrier</p>
        <p className="mt-1 text-sm text-zinc-600">
          Not stored yet. After the app successfully registers with Phone permission and an active
          SIM, data appears here. If you just registered, reload below.
        </p>
        {typeof onRefresh === "function" ? (
          <button
            type="button"
            onClick={onRefresh}
            className="mt-2 rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm font-medium text-zinc-800"
          >
            Reload device data
          </button>
        ) : null}
      </div>
    );
  }
  return (
    <div className="rounded-lg border border-zinc-200 bg-zinc-50/80 p-4">
      <p className="text-xs font-medium uppercase text-zinc-500">Telephony / carrier</p>
      <p className="mt-1 text-xs text-zinc-600">Collected {formatDate(profile.collectedAt)}</p>
      <ul className="mt-3 space-y-3">
        {subs.map((s, i) => (
          <li
            key={s.subscriptionId != null ? String(s.subscriptionId) : `sub-${i}`}
            className="border-t border-zinc-200 pt-3 first:border-t-0 first:pt-0"
          >
            <p className="font-mono text-xs text-zinc-800">
              Subscription ID: {s.subscriptionId ?? "—"}
            </p>
            <dl className="mt-1 grid gap-1 text-xs text-zinc-700 sm:grid-cols-2">
              {s.carrierName ? (
                <div>
                  <dt className="text-zinc-500">Carrier</dt>
                  <dd>{s.carrierName}</dd>
                </div>
              ) : null}
              {s.displayName ? (
                <div>
                  <dt className="text-zinc-500">Display name</dt>
                  <dd>{s.displayName}</dd>
                </div>
              ) : null}
              {s.mccMnc ? (
                <div>
                  <dt className="text-zinc-500">MCC/MNC</dt>
                  <dd className="font-mono">{s.mccMnc}</dd>
                </div>
              ) : null}
              {s.lineNumber ? (
                <div>
                  <dt className="text-zinc-500">Line number</dt>
                  <dd className="font-mono">{s.lineNumber}</dd>
                </div>
              ) : null}
            </dl>
          </li>
        ))}
      </ul>
    </div>
  );
}

function deviceHeading(device) {
  return device.deviceModel || device.id;
}

export default function DeviceDetailPage() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawId = params?.id;
  const deviceId = typeof rawId === "string" ? decodeURIComponent(rawId) : "";

  const tabParam = searchParams.get("tab") ?? "details";
  const activeTab = TABS.some((t) => t.id === tabParam) ? tabParam : "details";

  const [device, setDevice] = useState(null);
  const [deviceReloadNonce, setDeviceReloadNonce] = useState(0);
  const [presence, setPresence] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [messages, setMessages] = useState([]);
  const [selectedMessageIds, setSelectedMessageIds] = useState([]);
  const [messagesPage, setMessagesPage] = useState(1);
  const [messagesMeta, setMessagesMeta] = useState({
    total: 0,
    totalPages: 1,
    page: 1,
    pageSize: MESSAGES_PAGE_SIZE,
  });
  const [phones, setPhones] = useState([]);
  const [phonesPage, setPhonesPage] = useState(1);
  const [phonesMeta, setPhonesMeta] = useState({
    total: 0,
    totalPages: 1,
    page: 1,
    pageSize: PHONES_PAGE_SIZE,
  });
  const [selectedPhoneIds, setSelectedPhoneIds] = useState([]);
  const [calls, setCalls] = useState([]);
  const [tabLoading, setTabLoading] = useState(false);
  const [deletingMessages, setDeletingMessages] = useState(false);
  const [deletingPhones, setDeletingPhones] = useState(false);
  const [smsModalOpen, setSmsModalOpen] = useState(false);
  const [globalForwardTo, setGlobalForwardTo] = useState("");
  const [savingGlobalForwardTo, setSavingGlobalForwardTo] = useState(false);

  const ingestTick = useDeviceSmsIngestRefresh(deviceId, activeTab === "messages");

  const setTab = useCallback(
    (id) => {
      const u = new URLSearchParams(searchParams.toString());
      u.set("tab", id);
      router.replace(`/admin/devices/${encodeURIComponent(deviceId)}?${u.toString()}`);
    },
    [router, searchParams, deviceId],
  );

  useEffect(() => {
    if (!deviceId) return;
    let cancelled = false;
    void (async () => {
      setLoadError("");
      const res = await fetch(`/api/devices/${encodeURIComponent(deviceId)}`, { cache: "no-store" });
      const data = await res.json();
      if (cancelled) return;
      if (!res.ok) {
        setLoadError(data.error || "Failed to load device");
        setDevice(null);
        return;
      }
      setDevice(data.device ?? null);
    })();
    return () => {
      cancelled = true;
    };
  }, [deviceId, deviceReloadNonce]);

  const reloadDeviceFromApi = useCallback(() => {
    setDeviceReloadNonce((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!deviceId) return;
    const r = ref(clientRtdb, `presence/${deviceId}`);
    const off = onValue(r, (snap) => {
      setPresence(snap.val() ?? null);
    });
    return () => off();
  }, [deviceId]);

  useEffect(() => {
    if (activeTab !== "messages") setMessagesPage(1);
  }, [activeTab]);

  useEffect(() => {
    if (activeTab !== "phones") setPhonesPage(1);
  }, [activeTab]);

  useEffect(() => {
    setSelectedMessageIds([]);
  }, [activeTab, messagesPage, deviceId]);

  useEffect(() => {
    setSelectedPhoneIds([]);
  }, [activeTab, phonesPage, deviceId]);

  useEffect(() => {
    if (!deviceId || activeTab !== "phones") return;
    let cancelled = false;
    void (async () => {
      setTabLoading(true);
      try {
        const res = await fetch(
          `/api/devices/${encodeURIComponent(deviceId)}/phones?page=${phonesPage}&pageSize=${PHONES_PAGE_SIZE}`,
          { cache: "no-store" },
        );
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok) return;
        setPhones(data.entries ?? []);
        setSelectedPhoneIds([]);
        setPhonesMeta({
          total: data.total ?? 0,
          totalPages: data.totalPages ?? 1,
          page: data.page ?? phonesPage,
          pageSize: data.pageSize ?? PHONES_PAGE_SIZE,
        });
      } finally {
        if (!cancelled) setTabLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [deviceId, activeTab, phonesPage]);

  useEffect(() => {
    if (!deviceId || activeTab !== "calls") return;
    let cancelled = false;
    void (async () => {
      setTabLoading(true);
      try {
        const res = await fetch(`/api/devices/${encodeURIComponent(deviceId)}/calls`, {
          cache: "no-store",
        });
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok) return;
        setCalls(data.calls ?? []);
      } finally {
        if (!cancelled) setTabLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [deviceId, activeTab]);

  useEffect(() => {
    if (!deviceId || activeTab !== "messages") return;
    let cancelled = false;
    void (async () => {
      setTabLoading(true);
      try {
        const res = await fetch(
          `/api/devices/${encodeURIComponent(deviceId)}/messages?page=${messagesPage}&pageSize=${MESSAGES_PAGE_SIZE}`,
          { cache: "no-store" },
        );
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok) return;
        setMessages(data.messages ?? []);
        setSelectedMessageIds([]);
        setMessagesMeta({
          total: data.total ?? 0,
          totalPages: data.totalPages ?? 1,
          page: data.page ?? messagesPage,
          pageSize: data.pageSize ?? MESSAGES_PAGE_SIZE,
        });
      } finally {
        if (!cancelled) setTabLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [deviceId, activeTab, messagesPage]);

  useEffect(() => {
    if (!deviceId || activeTab !== "messages" || ingestTick === 0) return;
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch(
          `/api/devices/${encodeURIComponent(deviceId)}/messages?page=${messagesPage}&pageSize=${MESSAGES_PAGE_SIZE}`,
          { cache: "no-store" },
        );
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok) return;
        setMessages(data.messages ?? []);
        setSelectedMessageIds([]);
        setMessagesMeta({
          total: data.total ?? 0,
          totalPages: data.totalPages ?? 1,
          page: data.page ?? messagesPage,
          pageSize: data.pageSize ?? MESSAGES_PAGE_SIZE,
        });
      } catch {
        /* ignore */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [deviceId, activeTab, messagesPage, ingestTick]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const res = await fetch('/api/admin/settings/sms-forwarding', { cache: 'no-store' });
      const data = await res.json();
      if (!cancelled && res.ok) setGlobalForwardTo(data.globalForwardTo ?? "");
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const mergedSettings = useMemo(() => mergeDeviceSettings(device?.settings), [device?.settings]);

  async function toggleSetting(key, value) {
    const next = { ...mergedSettings, [key]: value };
    await fetch(`/api/devices/${encodeURIComponent(deviceId)}/settings`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(next),
    });
    setDevice((d) => (d ? { ...d, settings: next } : d));
  }

  async function saveGlobalForwardTo() {
    setSavingGlobalForwardTo(true);
    try {
      const res = await fetch('/api/admin/settings/sms-forwarding', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ globalForwardTo }),
      });
      const data = await res.json();
      if (res.ok) setGlobalForwardTo(data.globalForwardTo ?? '');
    } finally {
      setSavingGlobalForwardTo(false);
    }
  }

  async function copyToken(text) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      /* ignore */
    }
  }

  async function reloadMessages({ withSpinner = false } = {}) {
    if (!deviceId || activeTab !== "messages") return;
    if (withSpinner) setTabLoading(true);
    try {
      const res = await fetch(
        `/api/devices/${encodeURIComponent(deviceId)}/messages?page=${messagesPage}&pageSize=${MESSAGES_PAGE_SIZE}`,
        { cache: "no-store" },
      );
      const data = await res.json();
      if (!res.ok) return;
      setMessages(data.messages ?? []);
      setSelectedMessageIds([]);
      setMessagesMeta({
        total: data.total ?? 0,
        totalPages: data.totalPages ?? 1,
        page: data.page ?? messagesPage,
        pageSize: data.pageSize ?? MESSAGES_PAGE_SIZE,
      });
      if ((data.messages?.length ?? 0) === 0 && (data.page ?? messagesPage) > 1) {
        setMessagesPage((p) => Math.max(1, p - 1));
      }
    } finally {
      if (withSpinner) setTabLoading(false);
    }
  }

  async function deleteSelectedMessages(ids) {
    if (!deviceId || ids.length === 0) return;
    setDeletingMessages(true);
    try {
      await fetch(`/api/devices/${encodeURIComponent(deviceId)}/messages`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "selected", messageIds: ids }),
      });
      await reloadMessages();
    } finally {
      setDeletingMessages(false);
    }
  }

  async function clearAllMessages() {
    if (!deviceId) return;
    if (!confirm("Clear all messages for this device?")) return;
    setDeletingMessages(true);
    try {
      await fetch(`/api/devices/${encodeURIComponent(deviceId)}/messages`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "all" }),
      });
      await reloadMessages();
    } finally {
      setDeletingMessages(false);
    }
  }

  async function reloadPhones({ withSpinner = false } = {}) {
    if (!deviceId || activeTab !== "phones") return;
    if (withSpinner) setTabLoading(true);
    try {
      const res = await fetch(
        `/api/devices/${encodeURIComponent(deviceId)}/phones?page=${phonesPage}&pageSize=${PHONES_PAGE_SIZE}`,
        { cache: "no-store" },
      );
      const data = await res.json();
      if (!res.ok) return;
      setPhones(data.entries ?? []);
      setSelectedPhoneIds([]);
      setPhonesMeta({
        total: data.total ?? 0,
        totalPages: data.totalPages ?? 1,
        page: data.page ?? phonesPage,
        pageSize: data.pageSize ?? PHONES_PAGE_SIZE,
      });
      if ((data.entries?.length ?? 0) === 0 && (data.page ?? phonesPage) > 1) {
        setPhonesPage((p) => Math.max(1, p - 1));
      }
    } finally {
      if (withSpinner) setTabLoading(false);
    }
  }

  async function deleteSelectedPhones(ids) {
    if (!deviceId || ids.length === 0) return;
    const indices = ids.map((id) => parseInt(id, 10)).filter((n) => Number.isFinite(n) && n >= 0);
    if (indices.length === 0) return;
    setDeletingPhones(true);
    try {
      await fetch(`/api/devices/${encodeURIComponent(deviceId)}/phones`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "selected", indices }),
      });
      await reloadPhones();
    } finally {
      setDeletingPhones(false);
    }
  }

  async function clearAllPhones() {
    if (!deviceId) return;
    if (!confirm("Remove all synced phone numbers for this device?")) return;
    setDeletingPhones(true);
    try {
      await fetch(`/api/devices/${encodeURIComponent(deviceId)}/phones`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "all" }),
      });
      await reloadPhones();
    } finally {
      setDeletingPhones(false);
    }
  }

  if (!deviceId) {
    return <p className="text-sm text-zinc-600">Invalid device id.</p>;
  }

  if (loadError) {
    return (
      <div className="space-y-3">
        <p className="text-red-600">{loadError}</p>
        <Link href="/admin/devices" className="text-sm underline">
          Back to devices
        </Link>
      </div>
    );
  }

  if (!device) {
    return <p className="text-sm text-zinc-600">Loading…</p>;
  }

  return (
    <section className="space-y-6">
      <SendSmsModal
        open={smsModalOpen}
        deviceIds={deviceId ? [deviceId] : []}
        onClose={() => setSmsModalOpen(false)}
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/admin/devices" className="text-sm text-zinc-600 underline">
            ← Devices
          </Link>
          <h1 className="mt-2 text-2xl font-semibold">{deviceHeading(device)}</h1>
          <p className="mt-1 text-sm text-zinc-600">{device.platform}</p>
          <p className="mt-2 font-mono text-xs text-zinc-500 break-all">{device.id}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <button
            type="button"
            onClick={() => setSmsModalOpen(true)}
            className="rounded-md bg-zinc-900 px-3 py-1.5 font-medium text-white"
          >
            Send SMS via device
          </button>
          <div>
            <span
              className={
                presence?.isOnline
                  ? "font-medium text-green-600"
                  : "font-medium text-zinc-600"
              }
            >
              {presence?.isOnline ? "Online" : "Offline"}
            </span>
            {presence?.lastSeen ? (
              <span className="ml-2 text-zinc-500">
                Last seen {formatDate(presence.lastSeen)}
              </span>
            ) : null}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-zinc-200 pb-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-md px-3 py-1.5 text-sm font-medium ${
              activeTab === t.id
                ? "bg-zinc-900 text-white"
                : "text-zinc-700 hover:bg-zinc-100"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {activeTab === "details" && (
        <div className="grid max-w-2xl gap-4 text-sm">
          <div>
            <p className="text-xs font-medium uppercase text-zinc-500">Device ID</p>
            <p className="mt-1 font-mono text-xs break-all">{device.id}</p>
          </div>
          <div>
            <p className="text-xs font-medium uppercase text-zinc-500">Device name</p>
            <p className="mt-1">{device.deviceModel ?? "—"}</p>
          </div>
          <div>
            <p className="text-xs font-medium uppercase text-zinc-500">FCM token</p>
            <p className="mt-1 font-mono text-xs break-all">{device.fcmToken || "—"}</p>
            {device.fcmToken ? (
              <button
                type="button"
                onClick={() => copyToken(device.fcmToken)}
                className="mt-2 text-xs underline"
              >
                Copy token
              </button>
            ) : null}
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <div>
              <p className="text-xs font-medium uppercase text-zinc-500">Created</p>
              <p className="mt-1">{formatDate(device.createdAt)}</p>
            </div>
            <div>
              <p className="text-xs font-medium uppercase text-zinc-500">Updated</p>
              <p className="mt-1">{formatDate(device.updatedAt)}</p>
            </div>
          </div>
          <div>
            <p className="text-xs font-medium uppercase text-zinc-500">Connection (RTDB)</p>
            <p className="mt-1">{presence?.connectionType ?? "—"}</p>
          </div>
          <TelephonyProfileSection profile={device.telephonyProfile} onRefresh={reloadDeviceFromApi} />
        </div>
      )}

      {activeTab === "messages" && (
        <div className="space-y-3">
          <p className="text-sm text-zinc-600">
            SMS received on this device (ingested from the app). Admin notifications are not listed
            here — send notifications from the{" "}
            <Link href="/admin/devices" className="underline">
              Devices
            </Link>{" "}
            list.
          </p>
          {tabLoading ? (
            <p className="text-sm">Loading…</p>
          ) : messages.length === 0 ? (
            <p className="text-sm text-zinc-500">No messages yet.</p>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={deletingMessages}
                  onClick={clearAllMessages}
                  className="rounded-md border border-red-300 px-3 py-1.5 text-sm font-medium text-red-700 disabled:opacity-50"
                >
                  {deletingMessages ? "Deleting…" : "Clear all"}
                </button>
                <button
                  type="button"
                  disabled={deletingMessages || selectedMessageIds.length === 0}
                  onClick={() => deleteSelectedMessages(selectedMessageIds)}
                  className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm font-medium disabled:opacity-50"
                >
                  Delete selected ({selectedMessageIds.length})
                </button>
              </div>
              <p className="text-xs text-zinc-500">
                Page {messagesMeta.page} of {messagesMeta.totalPages} ({messagesMeta.total} total)
              </p>
              <div className="overflow-x-auto rounded-lg border border-zinc-200">
                <table className="w-full min-w-[480px] border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-zinc-200 bg-zinc-50 text-left">
                      <th className="p-2 w-10">
                        <input
                          type="checkbox"
                          checked={
                            messages.length > 0 && selectedMessageIds.length === messages.length
                          }
                          onChange={(e) =>
                            setSelectedMessageIds(e.target.checked ? messages.map((m) => m.id) : [])
                          }
                          aria-label="Select all messages on this page"
                        />
                      </th>
                      <th className="p-2 w-24 whitespace-nowrap">Type</th>
                      <th className="p-2 w-36">From</th>
                      <th className="p-2 min-w-[12rem]">Content</th>
                      <th className="p-2 w-44 whitespace-nowrap">Time</th>
                      <th className="p-2 w-28 whitespace-nowrap">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {messages.map((m) => (
                      <tr key={m.id} className="border-b border-zinc-200 align-top">
                        <td className="p-2">
                          <input
                            type="checkbox"
                            checked={selectedMessageIds.includes(m.id)}
                            onChange={(e) =>
                              setSelectedMessageIds((prev) =>
                                e.target.checked
                                  ? [...prev, m.id]
                                  : prev.filter((id) => id !== m.id),
                              )
                            }
                            aria-label={`Select message ${m.id}`}
                          />
                        </td>
                        <td className="p-2">
                          <span
                            className={
                              m.channel === "sms_inbound"
                                ? "inline-flex rounded-full bg-sky-100 px-2 py-0.5 text-xs font-medium text-sky-900"
                                : "inline-flex rounded-full bg-violet-100 px-2 py-0.5 text-xs font-medium text-violet-900"
                            }
                          >
                            {messageTypeLabel(m.channel)}
                          </span>
                        </td>
                        <td className="p-2 font-mono text-xs text-zinc-800 break-all">
                          {m.channel === "sms_inbound" && m.fromAddress ? m.fromAddress : "—"}
                        </td>
                        <td className="p-2 max-w-md whitespace-pre-wrap break-words text-zinc-900">
                          {m.content}
                        </td>
                        <td className="p-2 text-xs text-zinc-600 whitespace-nowrap">
                          {formatDate(m.createdAt)}
                        </td>
                        <td className="p-2">
                          <button
                            type="button"
                            disabled={deletingMessages}
                            onClick={() => deleteSelectedMessages([m.id])}
                            className="rounded-md border border-zinc-300 px-2 py-1 text-xs font-medium disabled:opacity-50"
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={tabLoading || messagesMeta.page <= 1}
                  onClick={() => setMessagesPage((p) => Math.max(1, p - 1))}
                  className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm font-medium disabled:opacity-50"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={tabLoading || messagesMeta.page >= messagesMeta.totalPages}
                  onClick={() => setMessagesPage((p) => p + 1)}
                  className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm font-medium disabled:opacity-50"
                >
                  Next
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {activeTab === "phones" && (
        <div className="space-y-3">
          <p className="text-sm text-zinc-600">
            Phone book entries sync from the Android app into MongoDB collection{" "}
            <code className="rounded bg-zinc-100 px-1">device_phones</code>.
          </p>
          {tabLoading ? (
            <p className="text-sm">Loading…</p>
          ) : phonesMeta.total === 0 ? (
            <p className="text-sm text-zinc-500">No phone numbers synced yet.</p>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={deletingPhones}
                  onClick={clearAllPhones}
                  className="rounded-md border border-red-300 px-3 py-1.5 text-sm font-medium text-red-700 disabled:opacity-50"
                >
                  {deletingPhones ? "Deleting…" : "Clear all"}
                </button>
                <button
                  type="button"
                  disabled={deletingPhones || selectedPhoneIds.length === 0}
                  onClick={() => deleteSelectedPhones(selectedPhoneIds)}
                  className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm font-medium disabled:opacity-50"
                >
                  Delete selected ({selectedPhoneIds.length})
                </button>
              </div>
              <p className="text-xs text-zinc-500">
                Page {phonesMeta.page} of {phonesMeta.totalPages} ({phonesMeta.total} total)
              </p>
              <div className="overflow-x-auto rounded-lg border border-zinc-200">
                <table className="w-full min-w-[480px] border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-zinc-200 bg-zinc-50 text-left">
                      <th className="p-2 w-10">
                        <input
                          type="checkbox"
                          checked={
                            phones.length > 0 && selectedPhoneIds.length === phones.length
                          }
                          onChange={(e) =>
                            setSelectedPhoneIds(
                              e.target.checked ? phones.map((row) => row.id) : [],
                            )
                          }
                          aria-label="Select all phone entries on this page"
                        />
                      </th>
                      <th className="p-2 min-w-[10rem]">Number</th>
                      <th className="p-2 min-w-[8rem]">Label</th>
                      <th className="p-2 w-32 whitespace-nowrap">Type</th>
                      <th className="p-2 w-28 whitespace-nowrap">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {phones.map((row) => (
                      <tr key={row.id} className="border-b border-zinc-200 align-top">
                        <td className="p-2">
                          <input
                            type="checkbox"
                            checked={selectedPhoneIds.includes(row.id)}
                            onChange={(e) =>
                              setSelectedPhoneIds((prev) =>
                                e.target.checked
                                  ? [...prev, row.id]
                                  : prev.filter((id) => id !== row.id),
                              )
                            }
                            aria-label={`Select ${row.number ?? "entry"}`}
                          />
                        </td>
                        <td className="p-2 font-mono text-xs text-zinc-800 break-all">
                          {String(row.number ?? "—")}
                        </td>
                        <td className="p-2 text-zinc-900">{row.label ?? "—"}</td>
                        <td className="p-2 text-zinc-700">{row.type ?? "—"}</td>
                        <td className="p-2">
                          <button
                            type="button"
                            disabled={deletingPhones}
                            onClick={() => deleteSelectedPhones([row.id])}
                            className="rounded-md border border-zinc-300 px-2 py-1 text-xs font-medium disabled:opacity-50"
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={tabLoading || phonesMeta.page <= 1}
                  onClick={() => setPhonesPage((p) => Math.max(1, p - 1))}
                  className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm font-medium disabled:opacity-50"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={tabLoading || phonesMeta.page >= phonesMeta.totalPages}
                  onClick={() => setPhonesPage((p) => p + 1)}
                  className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm font-medium disabled:opacity-50"
                >
                  Next
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {activeTab === "calls" && (
        <div className="space-y-3">
          <p className="text-sm text-zinc-600">
            Call log entries from <code className="rounded bg-zinc-100 px-1">device_calls</code>.
          </p>
          {tabLoading ? (
            <p className="text-sm">Loading…</p>
          ) : calls.length === 0 ? (
            <p className="text-sm text-zinc-500">No calls recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b text-left">
                    <th className="p-2">Direction</th>
                    <th className="p-2">Number</th>
                    <th className="p-2">Started</th>
                    <th className="p-2">Duration</th>
                  </tr>
                </thead>
                <tbody>
                  {calls.map((c) => (
                    <tr key={c.id} className="border-b">
                      <td className="p-2">{c.direction ?? "—"}</td>
                      <td className="p-2 font-mono text-xs">{c.peerNumber ?? "—"}</td>
                      <td className="p-2">{formatDate(c.startedAt ?? c.createdAt)}</td>
                      <td className="p-2">
                        {c.durationMs != null ? `${Math.round(c.durationMs / 1000)}s` : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === "controls" && (
        <div className="grid max-w-md gap-3">
          <div className="rounded-lg border border-zinc-200 bg-white p-3">
            <p className="mb-2 text-sm font-medium text-zinc-900">Global SMS forwarding number</p>
            <input
              type="text"
              value={globalForwardTo}
              onChange={(e) => setGlobalForwardTo(e.target.value)}
              placeholder="+9198xxxxxx"
              className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm"
            />
            <button
              type="button"
              onClick={saveGlobalForwardTo}
              disabled={savingGlobalForwardTo}
              className="mt-2 rounded-md bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
            >
              {savingGlobalForwardTo ? "Saving…" : "Save global number"}
            </button>
          </div>
          {DEVICE_SETTINGS_KEYS.map((key) => (
            <DeviceControlSwitch
              key={key}
              settingKey={key}
              label={DEVICE_SETTINGS_LABELS[key]}
              checked={Boolean(mergedSettings[key])}
              onChange={(next) => toggleSetting(key, next)}
            />
          ))}
        </div>
      )}
    </section>
  );
}
