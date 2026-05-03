"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { onChildAdded, ref } from "firebase/database";
import { clientRtdb } from "@/lib/firebase/client";

const PAGE_SIZE = 50;

function formatDate(v) {
    if (v == null) return "—";
    try {
        const d = v instanceof Date ? v : new Date(v);
        if (Number.isNaN(d.getTime())) return "—";
        return d.toLocaleString(undefined, {
            year: "numeric",
            month: "short",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
        });
    } catch {
        return "—";
    }
}

export default function AllMessagesPage() {
    const [messages, setMessages] = useState([]);
    const [loading, setLoading] = useState(true);
    const [page, setPage] = useState(1);
    const [total, setTotal] = useState(0);
    const [hasMore, setHasMore] = useState(false);

    const loadMessages = useCallback(async (p) => {
        setLoading(true);
        try {
            const res = await fetch(`/api/messages?page=${p}&pageSize=${PAGE_SIZE}`, { cache: "no-store" });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Failed to load");
            if (p === 1) {
                setMessages(data.messages ?? []);
            } else {
                setMessages((prev) => [...(data.messages ?? []), ...prev]);
            }
            setTotal(data.total ?? 0);
            setPage(data.page ?? p);
            setHasMore((data.page ?? p) < (data.totalPages ?? 1));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void loadMessages(1);
    }, [loadMessages]);

    useEffect(() => {
        const messagesRef = ref(clientRtdb, "adminEvents/allMessages");
        const off = onChildAdded(messagesRef, (snap) => {
            const newMessage = snap.val();
            if (newMessage) {
                setMessages((prev) => [newMessage, ...prev]);
                setTotal((prev) => prev + 1);
            }
        });
        return () => off();
    }, []);

    const loadMore = () => {
        if (!loading && hasMore) {
            void loadMessages(page + 1);
        }
    };

    return (
        <div className="space-y-6">
            <div>
                <h1 className="text-2xl font-bold text-zinc-900">All Messages</h1>
                <p className="text-zinc-600">Real-time messages from all devices</p>
            </div>

            <div className="rounded-lg border border-zinc-200 bg-white">
                <div className="border-b border-zinc-200 px-4 py-3">
                    <p className="text-sm font-medium text-zinc-900">
                        Total Messages: {total}
                    </p>
                </div>
                <div className="divide-y divide-zinc-200">
                    {messages.length === 0 && !loading ? (
                        <div className="px-4 py-8 text-center text-zinc-500">
                            No messages yet
                        </div>
                    ) : (
                        messages.map((msg, index) => (
                            <div key={msg.messageId || index} className="px-4 py-3">
                                <div className="flex items-start justify-between">
                                    <div className="flex-1">
                                        <div className="flex items-center gap-2">
                                            <span className="text-sm font-medium text-zinc-900">
                                                From: {msg.fromAddress || "Unknown"}
                                            </span>
                                            <span className="text-xs text-zinc-500">
                                                Device: {msg.deviceId}
                                            </span>
                                        </div>
                                        <p className="mt-1 text-sm text-zinc-700">{msg.content}</p>
                                    </div>
                                    <div className="text-xs text-zinc-500">
                                        {formatDate(msg.createdAt)}
                                    </div>
                                </div>
                            </div>
                        ))
                    )}
                </div>
                {hasMore && (
                    <div className="border-t border-zinc-200 px-4 py-3">
                        <button
                            onClick={loadMore}
                            disabled={loading}
                            className="w-full rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
                        >
                            {loading ? "Loading…" : "Load More"}
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
}