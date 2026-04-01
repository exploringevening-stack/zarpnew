import { redirect } from "next/navigation";

export default function FormsRedirectPage() {
  redirect("/admin/users");
}
