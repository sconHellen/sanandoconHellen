import { getDb } from "@/db/client";
import { exportPerson } from "@/lib/admin/ops";
import { getAdmin } from "@/lib/admin/session";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await getAdmin();
  if (!admin) return new Response("No autorizado", { status: 401 });
  const { id } = await params;
  if (!UUID.test(id)) return new Response("No encontrado", { status: 404 });
  const data = await exportPerson(getDb(), admin.userId, id);
  if (!data) return new Response("No encontrado", { status: 404 });
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="datos-${id}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
