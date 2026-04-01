import { Suspense } from "react";

export default function LoginLayout({ children }) {
  return <Suspense fallback={<div className="p-8 text-center text-sm text-zinc-500">Loading…</div>}>{children}</Suspense>;
}
