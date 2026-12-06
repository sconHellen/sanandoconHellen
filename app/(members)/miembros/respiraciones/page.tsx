import { redirect } from "next/navigation";

// Everything now lives on the personal page (decision of 2026-12-02); old links keep working.
export default function Page() {
  redirect("/miembros#respiraciones");
}
