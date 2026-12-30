import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/mongodb";
import type { TyreBalanceRow } from "@/lib/excelParser";
import {
  extractPid2FromBarcode,
  parseBarcodeInput,
} from "@/lib/fgsAllocator";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export interface OutScanRecord {
  barcode: string;
  pid2: string;
  tyreName: string;
  fgsInvert: boolean;
  fgsInvertedAt: string | null;
  scannedAt: string;
}

export interface OutScanOutcome {
  barcode: string;
  pid2: string;
  tyreName: string;
  result: "out" | "duplicate" | "unknown_pid";
  message: string;
}

export async function GET(req: NextRequest) {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!session.permissions.canViewOut) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const db = await getDb();
    const { searchParams } = new URL(req.url);
    const q = (searchParams.get("q") || "").trim();

    const filter: Record<string, unknown> = {};
    if (q) {
      const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.$or = [
        { barcode: { $regex: escaped, $options: "i" } },
        { pid2: { $regex: escaped, $options: "i" } },
        { tyreName: { $regex: escaped, $options: "i" } },
      ];
    }

    const outCol = db.collection("out_scans");
    const [scans, pidSummary, totalOutQty, totalFgsInvert] = await Promise.all([
      outCol
        .find(filter, { projection: { _id: 0 } })
        .sort({ scannedAt: -1 })
        .limit(300)
        .toArray(),
      outCol
        .aggregate<{
          pid2: string;
          tyreName: string;
          qty: number;
          fgsInvertCount: number;
        }>([
          ...(q ? [{ $match: filter }] : []),
          {
            $group: {
              _id: "$pid2",
              tyreName: { $first: "$tyreName" },
              qty: { $sum: 1 },
              fgsInvertCount: {
                $sum: { $cond: [{ $eq: ["$fgsInvert", true] }, 1, 0] },
              },
            },
          },
          {
            $project: {
              _id: 0,
              pid2: "$_id",
              tyreName: 1,
              qty: 1,
              fgsInvertCount: 1,
            },
          },
          { $sort: { qty: -1, pid2: 1 } },
        ])
        .toArray(),
      outCol.countDocuments({}),
      outCol.countDocuments({ fgsInvert: true }),
    ]);

    return NextResponse.json({
      scans,
      pidSummary,
      totals: {
        totalOutQty,
        totalFgsInvert,
        activeOutQty: Math.max(0, totalOutQty - totalFgsInvert),
      },
    });
  } catch (err) {
    console.error("OUT GET error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load OUT data." },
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
    if (!session.permissions.canViewOut || !session.permissions.canEditFgs) {
      return NextResponse.json(
        { error: "Read-only access: OUT scanning is disabled for your account." },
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
    const outCol = db.collection("out_scans");
    const tyresCol = db.collection("tyres");

    const extracted = barcodes.map((barcode) => ({
      barcode,
      pid2: extractPid2FromBarcode(barcode),
    }));
    const uniquePids = Array.from(new Set(extracted.map((e) => e.pid2)));
    const pidQueryVariants = Array.from(
      new Set([...uniquePids, ...uniquePids.map((p) => p.toLowerCase())])
    );

    const [existingDocs, matchingTyres] = await Promise.all([
      outCol
        .find({ barcode: { $in: barcodes } }, { projection: { barcode: 1 } })
        .toArray(),
      tyresCol
        .find(
          { pid2: { $in: pidQueryVariants } },
          { projection: { _id: 0, pid2: 1, tyreName: 1 } }
        )
        .toArray(),
    ]);

    const existingBarcodeSet = new Set(
      existingDocs.map((d) => String(d.barcode).toUpperCase())
    );

    const tyreMap = new Map<string, TyreBalanceRow>();
    for (const t of matchingTyres as unknown as TyreBalanceRow[]) {
      tyreMap.set(t.pid2.trim().toUpperCase(), t);
    }

    const docsToInsert: OutScanRecord[] = [];
    const outcomes: OutScanOutcome[] = [];
    const now = new Date().toISOString();

    for (const item of extracted) {
      if (existingBarcodeSet.has(item.barcode)) {
        outcomes.push({
          barcode: item.barcode,
          pid2: item.pid2,
          tyreName: tyreMap.get(item.pid2)?.tyreName || "",
          result: "duplicate",
          message: "Already scanned in OUT.",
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
          message: `PID2 "${item.pid2}" not found in ORDER BALANCE.`,
        });
        continue;
      }

      const doc: OutScanRecord = {
        barcode: item.barcode,
        pid2: tyre.pid2.trim().toUpperCase(),
        tyreName: tyre.tyreName,
        fgsInvert: false,
        fgsInvertedAt: null,
        scannedAt: now,
      };
      docsToInsert.push(doc);
      existingBarcodeSet.add(item.barcode);

      outcomes.push({
        barcode: doc.barcode,
        pid2: doc.pid2,
        tyreName: doc.tyreName,
        result: "out",
        message: "Dispatched to Shop Floor (OUT).",
      });
    }

    if (docsToInsert.length > 0) {
      await outCol.insertMany(docsToInsert, { ordered: false });
    }

    return NextResponse.json({
      ok: true,
      processed: outcomes.length,
      inserted: docsToInsert.length,
      outcomes,
    });
  } catch (err) {
    console.error("OUT POST error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to process OUT scan." },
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
    if (!session.permissions.canViewOut || !session.permissions.canEditFgs) {
      return NextResponse.json(
        { error: "Read-only access: deleting OUT scans is disabled for your account." },
        { status: 403 }
      );
    }

    const db = await getDb();
    const { searchParams } = new URL(req.url);
    const barcode = searchParams.get("barcode");
    const clearAll = searchParams.get("all") === "true";

    if (clearAll) {
      await db.collection("out_scans").deleteMany({});
      return NextResponse.json({ ok: true, clearedAll: true });
    }

    if (!barcode) {
      return NextResponse.json(
        { error: "Provide barcode or all=true." },
        { status: 400 }
      );
    }

    const res = await db
      .collection("out_scans")
      .deleteOne({ barcode: barcode.trim().toUpperCase() });

    return NextResponse.json({
      ok: true,
      deletedCount: res.deletedCount,
    });
  } catch (err) {
    console.error("OUT DELETE error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete OUT scan." },
      { status: 500 }
    );
  }
}
