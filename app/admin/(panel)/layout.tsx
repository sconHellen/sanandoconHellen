import { cookies } from "next/headers";
import { AdminShell } from "@/components/admin/AdminShell";
import { ADMIN_NAV_COOKIE } from "@/lib/admin/nav";
import { requireAdmin } from "@/lib/admin/session";
import { adminSignOut } from "../actions";

// Every page and action also calls requireAdmin() (layouts are not re-run on client navigation).
export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  const collapsed = (await cookies()).get(ADMIN_NAV_COOKIE)?.value === "collapsed";
  return (
    <AdminShell name={admin.name} email={admin.email} initialCollapsed={collapsed} signOut={adminSignOut}>
      {children}
    </AdminShell>
  );
}
