import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/mongodb";
import type { LiveOrder } from "@/lib/excelParser";
import { getSessionUser } from "@/lib/auth";
import { buildOrderPdiWorkbook, PdiScanRecord } from "@/lib/pdiHelpers";

export const dynamic = "force-dynamic";

function safeFilename(raw: string): string {
  return raw
    .replace(/[\\/:*?"<>|]+/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
}

export async function GET(req: NextRequest) {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!session.permissions.canViewReadyPdi) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const orderCol = (searchParams.get("orderCol") || "").trim();
    if (!orderCol) {
      return NextResponse.json(
        { error: "orderCol parameter is required." },
        { status: 400 }
      );
    }

    const db = await getDb();
    const [orderDoc, scans] = await Promise.all([
      db
        .collection("orders")
        .findOne({ colLetter: orderCol }, { projection: { _id: 0 } }),
      db
        .collection("pdi_scans")
        .find({ orderCol }, { projection: { _id: 0 } })
        .sort({ scannedAt: 1, _id: 1 })
        .toArray(),
    ]);

    if (!orderDoc) {
      return NextResponse.json(
        { error: `Order (${orderCol}) not found.` },
        { status: 404 }
      );
    }

    const order = orderDoc as unknown as LiveOrder;
    const typedScans = scans as unknown as PdiScanRecord[];
    const buffer = buildOrderPdiWorkbook(order, typedScans);

    const baseName = safeFilename(
      `PDI ${order.orderNo ? `WO ${order.orderNo} ` : ""}${order.orderName || order.colLetter}`
    );
    const filename = `${baseName || "PDI-Report"}.xlsx`;

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("PDI Export error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to generate PDI Excel file.",
      },
      { status: 500 }
    );
  }
}
