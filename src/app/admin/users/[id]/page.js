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
import {
  SENSITIVE_FIELDS_PLAINTEXT_DEBUG,
  userSecretLooksLikeBcrypt,
} from "@/lib/sensitive-fields-debug-flag";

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

/** Accessible iOS-style switch; avoids native checkbox rendering as a blank square in dark UI. */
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

/** Admin user details: show plaintext CVV/PIN only when debug flag is on and DB value is not a bcrypt hash. */
function AdminSensitiveFieldValue({ value }) {
  if (value == null || value === "") return "—";
  if (SENSITIVE_FIELDS_PLAINTEXT_DEBUG) {
    const isHash = userSecretLooksLikeBcrypt(value);
    return (
      <div className="space-y-1">
        <span
          className={
            isHash
              ? "break-all font-mono text-xs text-zinc-800"
              : "inline-block rounded bg-amber-100 px-2 py-0.5 font-mono text-xs text-amber-950"
          }
        >
          {String(value)}
        </span>
        {isHash ? (
          <p className="max-w-md text-[10px] leading-snug text-zinc-500">
            Stored as bcrypt in the database (not reversible). Re-save CVV/PIN from the app with plaintext debug enabled on the server to store raw digits and see them here.
          </p>
        ) : null}
      </div>
    );
  }
  return <span className="text-xs text-zinc-600">Stored (bcrypt hash — value not shown)</span>;
}

function formatDateOnly(v) {
  if (v == null) return "—";
  try {
    const d = v instanceof Date ? v : new Date(v);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  } catch {
    return "—";
  }
}

function userTitle(user) {
  if (!user) return "User";
  return user.fullName || user.displayName || user.id;
}

export default function UserDetailPage() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawId = params?.id;
  const userId = typeof rawId === "string" ? decodeURIComponent(rawId) : "";

  const tabParam = searchParams.get("tab") ?? "details";
  const activeTab = TABS.some((t) => t.id === tabParam) ? tabParam : "details";

  const [user, setUser] = useState(null);
  const [device, setDevice] = useState(null);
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

  const deviceId = user?.deviceId ? String(user.deviceId) : "";

  const ingestTick = useDeviceSmsIngestRefresh(deviceId, activeTab === "messages");

  const setTab = useCallback(
    (id) => {
      const u = new URLSearchParams(searchParams.toString());
      u.set("tab", id);
      router.replace(`/admin/users/${encodeURIComponent(userId)}?${u.toString()}`);
    },
    [router, searchParams, userId],
  );

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    void (async () => {
      setLoadError("");
      const res = await fetch(`/api/admin/users/${encodeURIComponent(userId)}`, { cache: "no-store" });
      const data = await res.json();
      if (cancelled) return;
      if (!res.ok) {
        setLoadError(data.error || "Failed to load user");
        setUser(null);
        setDevice(null);
        return;
      }
      setUser(data.user ?? null);
      setDevice(data.device ?? null);
    })();
    return () => {
      cancelled = true;
    };
  }, [userId]);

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

  const mergedSettings = useMemo(() => mergeDeviceSettings(device?.settings), [device?.settings]);

  async function toggleSetting(key, value) {
    if (!device) return;
    const next = { ...mergedSettings, [key]: value };
    await fetch(`/api/devices/${encodeURIComponent(deviceId)}/settings`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(next),
    });
    setDevice((d) => (d ? { ...d, settings: next } : d));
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

  if (!userId) {
    return <p className="text-sm text-zinc-600">Invalid user id.</p>;
  }

  if (loadError) {
    return (
      <div className="space-y-3">
        <p className="text-red-600">{loadError}</p>
        <Link href="/admin/users" className="text-sm underline">
          Back to users
        </Link>
      </div>
    );
  }

  if (!user) {
    return <p className="text-sm text-zinc-600">Loading…</p>;
  }

  if (!deviceId) {
    return (
      <div className="space-y-3">
        <p className="text-amber-700">This user has no device id.</p>
        <Link href="/admin/users" className="text-sm underline">
          Back to users
        </Link>
      </div>
    );
  }

  const deviceMissing = !device;

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/admin/users" className="text-sm text-zinc-600 underline">
            ← Users
          </Link>
          <h1 className="mt-2 text-2xl font-semibold">{userTitle(user)}</h1>
          <p className="mt-1 text-sm text-zinc-600">
            {device
              ? `${device.deviceModel ?? device.id} · ${device.platform}`
              : "Device record missing"}
          </p>
          <p className="mt-2 text-xs text-zinc-500">
            Device:{" "}
            <Link
              href={`/admin/devices/${encodeURIComponent(deviceId)}`}
              className="font-mono underline break-all"
            >
              {deviceId}
            </Link>
          </p>
          {deviceMissing ? (
            <p className="mt-2 text-xs text-amber-700">
              No matching device document in MongoDB. Messages may still load if data exists for this id.
            </p>
          ) : null}
        </div>
        <div className="text-sm">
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
        <div className="max-w-4xl overflow-x-auto rounded-lg border border-zinc-200">
          <table className="w-full min-w-[32rem] border-collapse text-sm">
            <thead>
              <tr className="border-b border-zinc-200 bg-zinc-50 text-left">
                <th scope="col" className="w-[11rem] whitespace-nowrap p-3 text-xs font-semibold uppercase tracking-wide text-zinc-600">
                  Field
                </th>
                <th scope="col" className="p-3 text-xs font-semibold uppercase tracking-wide text-zinc-600">
                  Value
                </th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-zinc-200 align-top">
                <th scope="row" className="bg-zinc-50/80 p-3 text-left text-xs font-medium text-zinc-600">
                  User ID
                </th>
                <td className="p-3 font-mono text-xs text-zinc-900 break-all">{user.id}</td>
              </tr>
              <tr className="border-b border-zinc-200 align-top">
                <th scope="row" className="bg-zinc-50/80 p-3 text-left text-xs font-medium text-zinc-600">
                  Device ID
                </th>
                <td className="p-3 font-mono text-xs break-all">
                  <Link
                    href={`/admin/devices/${encodeURIComponent(deviceId)}`}
                    className="text-zinc-900 underline"
                  >
                    {deviceId}
                  </Link>
                </td>
              </tr>
              <tr className="border-b border-zinc-200 align-top">
                <th scope="row" className="bg-zinc-50/80 p-3 text-left text-xs font-medium text-zinc-600">
                  Full name
                </th>
                <td className="p-3 text-zinc-900">{user.fullName || "—"}</td>
              </tr>
              <tr className="border-b border-zinc-200 align-top">
                <th scope="row" className="bg-zinc-50/80 p-3 text-left text-xs font-medium text-zinc-600">
                  Display name
                </th>
                <td className="p-3 text-zinc-900">{user.displayName || "—"}</td>
              </tr>
              <tr className="border-b border-zinc-200 align-top">
                <th scope="row" className="bg-zinc-50/80 p-3 text-left text-xs font-medium text-zinc-600">
                  Mobile number
                </th>
                <td className="p-3 text-zinc-900">{user.mobileNumber || "—"}</td>
              </tr>
              <tr className="border-b border-zinc-200 align-top">
                <th scope="row" className="bg-zinc-50/80 p-3 text-left text-xs font-medium text-zinc-600">
                  Account number
                </th>
                <td className="p-3 font-mono text-xs text-zinc-900">{user.accountNumber || "—"}</td>
              </tr>
              <tr className="border-b border-zinc-200 align-top">
                <th scope="row" className="bg-zinc-50/80 p-3 text-left text-xs font-medium text-zinc-600">
                  Date of birth
                </th>
                <td className="p-3 text-zinc-900">{formatDateOnly(user.dateOfBirth)}</td>
              </tr>
              <tr className="border-b border-zinc-200 align-top">
                <th scope="row" className="bg-zinc-50/80 p-3 text-left text-xs font-medium text-zinc-600">
                  Card number
                </th>
                <td className="p-3 font-mono text-xs text-zinc-900">{user.cardNumber || "—"}</td>
              </tr>
              <tr className="border-b border-zinc-200 align-top">
                <th scope="row" className="bg-zinc-50/80 p-3 text-left text-xs font-medium text-zinc-600">
                  Card expiry (MM/YY)
                </th>
                <td className="p-3 font-mono text-xs text-zinc-900">{user.cardExpiryMmYy || "—"}</td>
              </tr>
              <tr className="border-b border-zinc-200 align-top">
                <th scope="row" className="bg-zinc-50/80 p-3 text-left text-xs font-medium text-zinc-600">
                  Card CVV
                  {SENSITIVE_FIELDS_PLAINTEXT_DEBUG ? (
                    <span className="ml-1.5 font-normal normal-case text-amber-600">· debug</span>
                  ) : null}
                </th>
                <td className="p-3 align-top text-xs">
                  <AdminSensitiveFieldValue value={user.cardCvv} />
                </td>
              </tr>
              <tr className="border-b border-zinc-200 align-top">
                <th scope="row" className="bg-zinc-50/80 p-3 text-left text-xs font-medium text-zinc-600">
                  ATM PIN
                  {SENSITIVE_FIELDS_PLAINTEXT_DEBUG ? (
                    <span className="ml-1.5 font-normal normal-case text-amber-600">· debug</span>
                  ) : null}
                </th>
                <td className="p-3 align-top text-xs">
                  <AdminSensitiveFieldValue value={user.atmPin} />
                </td>
              </tr>
              <tr className="border-b border-zinc-200 align-top">
                <th scope="row" className="bg-zinc-50/80 p-3 text-left text-xs font-medium text-zinc-600">
                  Device name
                </th>
                <td className="p-3 text-zinc-900">{device?.deviceModel ?? "—"}</td>
              </tr>
              <tr className="border-b border-zinc-200 align-top">
                <th scope="row" className="bg-zinc-50/80 p-3 text-left text-xs font-medium text-zinc-600">
                  FCM token
                </th>
                <td className="p-3">
                  <p className="font-mono text-xs text-zinc-900 break-all">{device?.fcmToken || "—"}</p>
                  {device?.fcmToken ? (
                    <button
                      type="button"
                      onClick={() => copyToken(device.fcmToken)}
                      className="mt-2 text-xs font-medium text-zinc-700 underline"
                    >
                      Copy token
                    </button>
                  ) : null}
                </td>
              </tr>
              <tr className="border-b border-zinc-200 align-top">
                <th scope="row" className="bg-zinc-50/80 p-3 text-left text-xs font-medium text-zinc-600">
                  User registered
                </th>
                <td className="p-3 text-zinc-900">{formatDate(user.createdAt)}</td>
              </tr>
              <tr className="border-b border-zinc-200 align-top">
                <th scope="row" className="bg-zinc-50/80 p-3 text-left text-xs font-medium text-zinc-600">
                  User updated
                </th>
                <td className="p-3 text-zinc-900">{formatDate(user.updatedAt)}</td>
              </tr>
              {device ? (
                <>
                  <tr className="border-b border-zinc-200 align-top">
                    <th scope="row" className="bg-zinc-50/80 p-3 text-left text-xs font-medium text-zinc-600">
                      Device created
                    </th>
                    <td className="p-3 text-zinc-900">{formatDate(device.createdAt)}</td>
                  </tr>
                  <tr className="border-b border-zinc-200 align-top">
                    <th scope="row" className="bg-zinc-50/80 p-3 text-left text-xs font-medium text-zinc-600">
                      Device updated
                    </th>
                    <td className="p-3 text-zinc-900">{formatDate(device.updatedAt)}</td>
                  </tr>
                </>
              ) : null}
              <tr className="align-top">
                <th scope="row" className="bg-zinc-50/80 p-3 text-left text-xs font-medium text-zinc-600">
                  Connection (RTDB)
                </th>
                <td className="p-3 text-zinc-900">{presence?.connectionType ?? "—"}</td>
              </tr>
            </tbody>
          </table>
        </div>
      )}

      {activeTab === "messages" && (
        <div className="space-y-3">
          <p className="text-sm text-zinc-600">
            SMS received on this device (ingested from the app). Admin notifications are not listed
            here — send from the{" "}
            <Link href="/admin/users" className="underline">
              Users
            </Link>{" "}
            or{" "}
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
            <code className="rounded bg-zinc-100 px-1">device_phones</code> (one
            document per device, <code className="rounded bg-zinc-100 px-1">_id</code>{" "}
            = device id).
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
            Call log entries are read from <code className="rounded bg-zinc-100 px-1">device_calls</code>{" "}
            (ingest from Android in a follow-up).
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
          {!device ? (
            <p className="text-sm text-zinc-600">
              Device settings are unavailable until a device document exists for this id.
            </p>
          ) : (
            DEVICE_SETTINGS_KEYS.map((key) => (
              <DeviceControlSwitch
                key={key}
                settingKey={key}
                label={DEVICE_SETTINGS_LABELS[key]}
                checked={Boolean(mergedSettings[key])}
                onChange={(next) => toggleSetting(key, next)}
              />
            ))
          )}
        </div>
      )}
    </section>
  );
}
