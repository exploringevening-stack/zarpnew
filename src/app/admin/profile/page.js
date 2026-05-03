"use client";

import { useEffect, useState } from "react";
import { signOut, useSession } from "next-auth/react";

export default function ProfilePage() {
  const { data: session, status } = useSession();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [passwordMsg, setPasswordMsg] = useState("");
  const [mobileNumber, setMobileNumber] = useState("");
  const [mobileMsg, setMobileMsg] = useState("");

  async function onChangePassword(e) {
    e.preventDefault();
    setPasswordMsg("");
    const res = await fetch("/api/admin/profile/password", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    const data = await res.json();
    if (!res.ok) {
      const err = data.error;
      const text =
        typeof err === "string"
          ? err
          : err && typeof err === "object"
            ? JSON.stringify(err)
            : "Update failed";
      setPasswordMsg(text);
      return;
    }
    setPasswordMsg("Password updated.");
    setCurrentPassword("");
    setNewPassword("");
  }

  async function onSaveMobile(e) {
    e.preventDefault();
    setMobileMsg("");
    const res = await fetch("/api/admin/profile/mobile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mobileNumber }),
    });
    const data = await res.json();
    if (!res.ok) {
      const err = data.error;
      const text =
        typeof err === "string"
          ? err
          : err && typeof err === "object"
            ? JSON.stringify(err)
            : "Update failed";
      setMobileMsg(text);
      return;
    }
    setMobileMsg("Mobile number saved.");
  }

  async function loadMobile() {
    const res = await fetch("/api/admin/profile/mobile", { cache: "no-store" });
    const data = await res.json();
    if (!res.ok) {
      return;
    }
    setMobileNumber(typeof data.mobileNumber === "string" ? data.mobileNumber : "");
  }

  useEffect(() => {
    if (status === "authenticated" && session?.user?.email) {
      void loadMobile();
    }
  }, [status, session?.user?.email]);

  if (status === "loading") {
    return <p className="text-sm text-zinc-600">Loading…</p>;
  }

  return (
    <section className="mx-auto max-w-md space-y-8">
      <div>
        <h1 className="text-2xl font-semibold">Profile</h1>
        <p className="mt-2 text-sm text-zinc-600">
          Signed in as <span className="font-medium text-zinc-900">{session?.user?.email}</span>
        </p>
        <button
          type="button"
          onClick={() => signOut({ callbackUrl: "/login" })}
          className="mt-4 rounded-md border border-zinc-300 px-4 py-2 text-sm font-medium"
        >
          Sign out
        </button>
      </div>

      <div className="rounded-lg border border-zinc-200 p-4">
        <h2 className="text-lg font-medium">Mobile number</h2>
        <form onSubmit={onSaveMobile} className="mt-4 grid gap-3">
          <label className="grid gap-1 text-sm">
            <span>Mobile number</span>
            <input
              type="text"
              autoComplete="tel"
              placeholder="+1 555 123 4567"
              className="rounded-md border border-zinc-300 px-3 py-2"
              value={mobileNumber}
              onChange={(e) => setMobileNumber(e.target.value)}
            />
          </label>
          <button
            type="submit"
            className="w-fit rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white"
          >
            Save mobile number
          </button>
          {mobileMsg ? <p className="text-sm text-zinc-700">{mobileMsg}</p> : null}
        </form>
      </div>

      <div className="rounded-lg border border-zinc-200 p-4">
        <h2 className="text-lg font-medium">Change password</h2>
        <form onSubmit={onChangePassword} className="mt-4 grid gap-3">
          <label className="grid gap-1 text-sm">
            <span>Current password</span>
            <input
              type="password"
              autoComplete="current-password"
              required
              className="rounded-md border border-zinc-300 px-3 py-2"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
          </label>
          <label className="grid gap-1 text-sm">
            <span>New password (min 8 characters)</span>
            <input
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              className="rounded-md border border-zinc-300 px-3 py-2"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
          </label>
          <button
            type="submit"
            className="w-fit rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white"
          >
            Update password
          </button>
          {passwordMsg ? <p className="text-sm text-zinc-700">{passwordMsg}</p> : null}
        </form>
      </div>
    </section>
  );
}
