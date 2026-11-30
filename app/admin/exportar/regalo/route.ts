import { getDb } from "@/db/client";
import { auditLog } from "@/db/schema";
import { listGifts, toCsv } from "@/lib/admin/ops";
import { getAdmin } from "@/lib/admin/session";

export async function GET() {
  const admin = await getAdmin();
  if (!admin) return new Response("No autorizado", { status: 401 });
  const db = getDb();
  const { rows } = await listGifts(db, 0, true);
  await db.insert(auditLog).values({ actorUserId: admin.userId, action: "admin_gift_export", metadata: { rows: rows.length } });
  return new Response("﻿" + toCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="regalo-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
