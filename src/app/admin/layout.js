import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { DashboardShell } from "@/components/dashboard/DashboardShell";

export default async function AdminLayout({ children }) {
  const session = await auth();
  if (!session?.user) {
    redirect("/login");
  }

  return <DashboardShell userEmail={session.user.email}>{children}</DashboardShell>;
}
