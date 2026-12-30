import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/mongodb";
import type { LiveOrder, TyreBalanceRow } from "@/lib/excelParser";
import {
  assignSlotForPid,
  buildOrderSlotMap,
  extractPid2FromBarcode,
  FgsScanRecord,
  getFgsCountsByOrderAndPid,
  parseBarcodeInput,
  reallocateAllScans,
} from "@/lib/fgsAllocator";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export interface ScanOutcome {
  barcode: string;
  pid2: string;
  tyreName: string;
  result: "allocated" | "excess" | "duplicate" | "unknown_pid";
  fromOutInvert?: boolean;
  matchedOrderCol: string | null;
  matchedOrderNo: string;
  matchedOrderName: string;
  message: string;
}

export async function GET(req: NextRequest) {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!session.permissions.canViewFgsTab) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const db = await getDb();
    const { searchParams } = new URL(req.url);
    const q = (searchParams.get("q") || "").trim();
    const status = (searchParams.get("status") || "").trim();

    const filter: Record<string, unknown> = {};
    if (status === "allocated" || status === "excess") {
      filter.status = status;
    }
    if (q) {
      const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.$or = [
        { barcode: { $regex: escaped, $options: "i" } },
        { pid2: { $regex: escaped, $options: "i" } },
        { tyreName: { $regex: escaped, $options: "i" } },
        { matchedOrderName: { $regex: escaped, $options: "i" } },
        { matchedOrderNo: { $regex: escaped, $options: "i" } },
      ];
    }

    const scanLimit = status === "excess" || status === "allocated" ? 1000 : 300;

    const [scans, orders, counts, totalScanned, totalAllocated, totalExcess] =
      await Promise.all([
        db
          .collection("fgs_scans")
          .find(filter, { projection: { _id: 0 } })
          .sort({ scannedAt: -1 })
          .limit(scanLimit)
          .toArray(),
        db
          .collection("orders")
          .find({}, { projection: { _id: 0 } })
          .sort({ colIndex: 1 })
          .toArray(),
        getFgsCountsByOrderAndPid(db),
        db.collection("fgs_scans").countDocuments({}),
        db.collection("fgs_scans").countDocuments({ status: "allocated" }),
        db.collection("fgs_scans").countDocuments({ status: "excess" }),
      ]);

    const typedOrders = orders as unknown as LiveOrder[];
    const orderSummary = typedOrders.map((order) => {
      const fgsTotal = counts.byOrder.get(order.colLetter) || 0;
      const itemsWithFgs = order.items.map((item) => {
        const key = `${order.colLetter}::${item.pid2.trim().toUpperCase()}`;
        const fgsCount = counts.byOrderAndPid.get(key) || 0;
        return {
          ...item,
          fgsCount,
        };
      });
      return {
        ...order,
        fgsTotal,
        items: itemsWithFgs,
      };
    });

    return NextResponse.json({
      scans,
      orderSummary,
      totals: {
        totalScanned,
        totalAllocated,
        totalExcess,
      },
    });
  } catch (err) {
    console.error("FGS GET error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load FGS data." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!session.permissions.canViewFgsTab || !session.permissions.canEditFgs) {
      return NextResponse.json(
        { error: "Read-only access: scanning is disabled for your account." },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const rawInput = body?.barcodes ?? body?.barcode ?? "";
    const barcodes = parseBarcodeInput(rawInput);

    if (barcodes.length === 0) {
      return NextResponse.json(
        { error: "Please enter or scan at least one barcode." },
        { status: 400 }
      );
    }

    const db = await getDb();
    const scansCol = db.collection("fgs_scans");
    const outCol = db.collection("out_scans");
    const tyresCol = db.collection("tyres");
    const ordersCol = db.collection("orders");

    // Extract PID2s and query matching tyres & existing duplicates
    const extracted = barcodes.map((barcode) => ({
      barcode,
      pid2: extractPid2FromBarcode(barcode),
    }));
    const uniquePids = Array.from(new Set(extracted.map((e) => e.pid2)));
    const pidQueryVariants = Array.from(
      new Set([...uniquePids, ...uniquePids.map((p) => p.toLowerCase())])
    );

    const [
      existingDocs,
      existingOutDocs,
      matchingTyres,
      orders,
      existingAllocatedScans,
    ] = await Promise.all([
      scansCol
        .find({ barcode: { $in: barcodes } }, { projection: { barcode: 1 } })
        .toArray(),
      outCol
        .find({ barcode: { $in: barcodes } }, { projection: { barcode: 1 } })
        .toArray(),
      tyresCol
        .find(
          { pid2: { $in: pidQueryVariants } },
          { projection: { _id: 0, pid2: 1, tyreName: 1 } }
        )
        .toArray(),
      ordersCol
        .find({}, { projection: { _id: 0 } })
        .sort({ colIndex: 1 })
        .toArray(),
      scansCol
        .find(
          { matchedOrderCol: { $ne: null }, pid2: { $in: uniquePids } },
          { projection: { matchedOrderCol: 1, pid2: 1 } }
        )
        .toArray(),
    ]);

    const existingBarcodeSet = new Set(
      existingDocs.map((d) => String(d.barcode).toUpperCase())
    );
    const existingOutSet = new Set(
      existingOutDocs.map((d) => String(d.barcode).toUpperCase())
    );

    const tyreMap = new Map<string, TyreBalanceRow>();
    for (const t of matchingTyres as unknown as TyreBalanceRow[]) {
      tyreMap.set(t.pid2.trim().toUpperCase(), t);
    }

    const slotMap = buildOrderSlotMap(orders as unknown as LiveOrder[]);

    // Seed existing used counts into slotMap
    for (const scan of existingAllocatedScans) {
      const pidKey = String(scan.pid2 || "").trim().toUpperCase();
      const col = String(scan.matchedOrderCol || "");
      const slots = slotMap.get(pidKey);
      if (!slots) continue;
      const target = slots.find((s) => s.colLetter === col);
      if (target) {
        target.used += 1;
      }
    }

    const docsToInsert: FgsScanRecord[] = [];
    const invertedOutBarcodes: string[] = [];
    const outcomes: ScanOutcome[] = [];
    const now = new Date().toISOString();

    for (const item of extracted) {
      if (existingBarcodeSet.has(item.barcode)) {
        outcomes.push({
          barcode: item.barcode,
          pid2: item.pid2,
          tyreName: tyreMap.get(item.pid2)?.tyreName || "",
          result: "duplicate",
          matchedOrderCol: null,
          matchedOrderNo: "",
          matchedOrderName: "",
          message: "Already scanned in FGS.",
        });
        continue;
      }

      const tyre = tyreMap.get(item.pid2);
      if (!tyre) {
        outcomes.push({
          barcode: item.barcode,
          pid2: item.pid2,
          tyreName: "",
          result: "unknown_pid",
          matchedOrderCol: null,
          matchedOrderNo: "",
          matchedOrderName: "",
          message: `PID2 "${item.pid2}" not found in ORDER BALANCE.`,
        });
        continue;
      }

      const assigned = assignSlotForPid(slotMap, item.pid2);
      const isOutInvert = existingOutSet.has(item.barcode);
      const doc: FgsScanRecord = {
        barcode: item.barcode,
        pid2: tyre.pid2.trim().toUpperCase(),
        tyreName: tyre.tyreName,
        matchedOrderCol: assigned.matchedOrderCol,
        matchedOrderNo: assigned.matchedOrderNo,
        matchedOrderName: assigned.matchedOrderName,
        status: assigned.status,
        fromOutInvert: isOutInvert,
        scannedAt: now,
      };
      docsToInsert.push(doc);
      existingBarcodeSet.add(item.barcode);

      if (isOutInvert) {
        invertedOutBarcodes.push(item.barcode);
      }

      const baseMsg =
        assigned.status === "allocated"
          ? `Matched to ${assigned.matchedOrderName}`
          : "No open live-month order balance left for this PID2 (saved as Excess FGS).";

      outcomes.push({
        barcode: doc.barcode,
        pid2: doc.pid2,
        tyreName: doc.tyreName,
        result: assigned.status,
        fromOutInvert: isOutInvert,
        matchedOrderCol: assigned.matchedOrderCol,
        matchedOrderNo: assigned.matchedOrderNo,
        matchedOrderName: assigned.matchedOrderName,
        message: isOutInvert ? `FGS INVERT — ${baseMsg}` : baseMsg,
      });
    }

    if (docsToInsert.length > 0) {
      await scansCol.insertMany(docsToInsert, { ordered: false });
    }
    if (invertedOutBarcodes.length > 0) {
      await outCol.updateMany(
        { barcode: { $in: invertedOutBarcodes } },
        { $set: { fgsInvert: true, fgsInvertedAt: now } }
      );
    }

    return NextResponse.json({
      ok: true,
      processed: outcomes.length,
      inserted: docsToInsert.length,
      outcomes,
    });
  } catch (err) {
    console.error("FGS POST error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to process scan." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!session.permissions.canViewFgsTab || !session.permissions.canEditFgs) {
      return NextResponse.json(
        { error: "Read-only access: deleting scans is disabled for your account." },
        { status: 403 }
      );
    }

    const db = await getDb();
    const { searchParams } = new URL(req.url);
    const barcode = searchParams.get("barcode");
    const clearAll = searchParams.get("all") === "true";

    if (clearAll) {
      await Promise.all([
        db.collection("fgs_scans").deleteMany({}),
        db
          .collection("out_scans")
          .updateMany({}, { $set: { fgsInvert: false, fgsInvertedAt: null } }),
      ]);
      return NextResponse.json({ ok: true, clearedAll: true });
    }

    if (!barcode) {
      return NextResponse.json(
        { error: "Provide barcode or all=true." },
        { status: 400 }
      );
    }

    const cleanBarcode = barcode.trim().toUpperCase();
    const res = await db
      .collection("fgs_scans")
      .deleteOne({ barcode: cleanBarcode });

    if (res.deletedCount > 0) {
      await Promise.all([
        reallocateAllScans(db),
        db
          .collection("out_scans")
          .updateOne(
            { barcode: cleanBarcode },
            { $set: { fgsInvert: false, fgsInvertedAt: null } }
          ),
      ]);
    }

    return NextResponse.json({
      ok: true,
      deletedCount: res.deletedCount,
    });
  } catch (err) {
    console.error("FGS DELETE error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete scan." },
      { status: 500 }
    );
  }
}
