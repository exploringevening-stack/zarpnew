"use client";

import { useCallback, useEffect, useState } from "react";
import { signIn, useSession } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { url } from "zod";

export default function LoginPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { status } = useSession();
  const callbackUrl = searchParams.get("callbackUrl") || "/admin/all-messages";
  const [email, setEmail] = useState(() => process.env.NEXT_PUBLIC_DEMO_ADMIN_EMAIL ?? "");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (status === "authenticated") {
      const safe = callbackUrl.startsWith("/") ? callbackUrl : "/admin/users";
      router.replace(safe);
    }
  }, [status, router, callbackUrl]);

  const onSubmit = useCallback(
    async (e) => {
      e.preventDefault();
      setError("");
      setLoading(true);
      try {
        const res = await signIn("credentials", {
          email,
          password,
          redirect: false,
        });
        if (res?.error) {
          setError(res.error === "CredentialsSignin" ? "Invalid email or password" : res.error);
          setLoading(false);
          return;
        }
        const safe = callbackUrl.startsWith("/") ? callbackUrl : "/admin/users";
        router.replace(safe);
        router.refresh();
      } catch (err) {
        setError(err?.message || "Sign-in failed");
      } finally {
        setLoading(false);
      }
    },
    [email, password, router, callbackUrl],
  );

  if (status === "authenticated") {
    return null;
  }

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center p-6" style={{ backgroundImage: "url('/background.png')", backgroundPosition:'center', backgroundSize:"cover" }} >
      <div className="w-full max-w-sm rounded-xl border border-zinc-200 p-6 shadow-sm" style={{backgroundColor:'#001d1b'}}>
        <h1 className="text-xl font-semibold text-white text-center">Admin sign in</h1>
        <form onSubmit={onSubmit} className="mt-6 flex flex-col gap-3">
          <label className="grid gap-1 text-sm">
            <span className="text-zinc-700">Email</span>
            <input
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="rounded-md border border-zinc-300 px-3 py-2 text-white"
            />
          </label>
          <label className="grid gap-1 text-sm">
            <span className="text-zinc-700">Password</span>
            <input
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="rounded-md border border-zinc-300 px-3 py-2 text-white"
            />
          </label>
          {error ? <p className="text-sm text-red-600">{error}</p> : null}
          <button
            type="submit"
            disabled={loading}
            className="mt-2 rounded-md bg-zinc-900 py-2 text-sm font-medium text-white disabled:opacity-60"
          >
            {loading ? "Signing in…" : "Sign in"}
          </button>
        </form>
      </div>
    </main>
  );
}
