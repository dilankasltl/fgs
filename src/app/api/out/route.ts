import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/mongodb";
import type { TyreBalanceRow } from "@/lib/excelParser";
import {
  extractPid2FromBarcode,
  parseBarcodeInput,
  reallocateAllScans,
} from "@/lib/fgsAllocator";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export interface RepairScanRecord {
  barcode: string;
  pid2: string;
  tyreName: string;
  removedFromFgs: boolean;
  removedFromLocation: string | null;
  previousOrderName: string;
  status: "Transfer to REPAIR";
  scannedAt: string;
  scannedBy: string;
}

export interface RepairScanOutcome {
  barcode: string;
  pid2: string;
  tyreName: string;
  removedFromFgs: boolean;
  removedFromLocation: string | null;
  result: "transferred" | "duplicate" | "unknown_pid";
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
        { removedFromLocation: { $regex: escaped, $options: "i" } },
        { previousOrderName: { $regex: escaped, $options: "i" } },
      ];
    }

    const repairCol = db.collection("repair_scans");
    const [scans, pidSummary, totalRepairQty, fromFgsCount, fromLocationCount] =
      await Promise.all([
        repairCol
          .find(filter, { projection: { _id: 0 } })
          .sort({ scannedAt: -1 })
          .limit(300)
          .toArray(),
        repairCol
          .aggregate<{
            pid2: string;
            tyreName: string;
            qty: number;
            fromFgsCount: number;
            fromLocationCount: number;
          }>([
            ...(q ? [{ $match: filter }] : []),
            {
              $group: {
                _id: "$pid2",
                tyreName: { $first: "$tyreName" },
                qty: { $sum: 1 },
                fromFgsCount: {
                  $sum: { $cond: [{ $eq: ["$removedFromFgs", true] }, 1, 0] },
                },
                fromLocationCount: {
                  $sum: {
                    $cond: [
                      {
                        $and: [
                          { $ne: ["$removedFromLocation", null] },
                          { $ne: ["$removedFromLocation", ""] },
                        ],
                      },
                      1,
                      0,
                    ],
                  },
                },
              },
            },
            {
              $project: {
                _id: 0,
                pid2: "$_id",
                tyreName: 1,
                qty: 1,
                fromFgsCount: 1,
                fromLocationCount: 1,
              },
            },
            { $sort: { qty: -1, pid2: 1 } },
          ])
          .toArray(),
        repairCol.countDocuments({}),
        repairCol.countDocuments({ removedFromFgs: true }),
        repairCol.countDocuments({
          removedFromLocation: { $nin: [null, ""] },
        }),
      ]);

    return NextResponse.json({
      scans,
      pidSummary,
      totals: {
        totalRepairQty,
        fromFgsCount,
        fromLocationCount,
      },
    });
  } catch (err) {
    console.error("REPAIR GET error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to load REPAIR data.",
      },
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
        {
          error:
            "Read-only access: REPAIR scanning is disabled for your account.",
        },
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
    const repairCol = db.collection("repair_scans");
    const fgsCol = db.collection("fgs_scans");
    const locCol = db.collection("fgs_locations");
    const tyresCol = db.collection("tyres");

    const extracted = barcodes.map((barcode) => ({
      barcode,
      pid2: extractPid2FromBarcode(barcode),
    }));
    const uniquePids = Array.from(new Set(extracted.map((e) => e.pid2)));
    const pidQueryVariants = Array.from(
      new Set([...uniquePids, ...uniquePids.map((p) => p.toLowerCase())])
    );

    const [existingRepairDocs, fgsDocs, locDocs, matchingTyres] =
      await Promise.all([
        repairCol
          .find({ barcode: { $in: barcodes } }, { projection: { barcode: 1 } })
          .toArray(),
        fgsCol
          .find(
            { barcode: { $in: barcodes } },
            {
              projection: {
                _id: 0,
                barcode: 1,
                pid2: 1,
                tyreName: 1,
                matchedOrderName: 1,
              },
            }
          )
          .toArray(),
        locCol
          .find(
            { barcode: { $in: barcodes } },
            {
              projection: {
                _id: 0,
                barcode: 1,
                pid2: 1,
                tyreName: 1,
                location: 1,
                orderName: 1,
              },
            }
          )
          .toArray(),
        tyresCol
          .find(
            { pid2: { $in: pidQueryVariants } },
            { projection: { _id: 0, pid2: 1, tyreName: 1 } }
          )
          .toArray(),
      ]);

    const existingRepairSet = new Set(
      existingRepairDocs.map((d) => String(d.barcode).toUpperCase())
    );
    const fgsMap = new Map<
      string,
      { pid2: string; tyreName: string; matchedOrderName: string }
    >();
    for (const d of fgsDocs) {
      fgsMap.set(String(d.barcode).toUpperCase(), {
        pid2: String(d.pid2 || ""),
        tyreName: String(d.tyreName || ""),
        matchedOrderName: String(d.matchedOrderName || ""),
      });
    }
    const locMap = new Map<
      string,
      { pid2: string; tyreName: string; location: string; orderName: string }
    >();
    for (const d of locDocs) {
      locMap.set(String(d.barcode).toUpperCase(), {
        pid2: String(d.pid2 || ""),
        tyreName: String(d.tyreName || ""),
        location: String(d.location || ""),
        orderName: String(d.orderName || ""),
      });
    }

    const tyreMap = new Map<string, TyreBalanceRow>();
    for (const t of matchingTyres as unknown as TyreBalanceRow[]) {
      tyreMap.set(t.pid2.trim().toUpperCase(), t);
    }

    const docsToInsert: RepairScanRecord[] = [];
    const fgsBarcodesToRemove: string[] = [];
    const locBarcodesToRemove: string[] = [];
    const outcomes: RepairScanOutcome[] = [];
    const now = new Date().toISOString();

    for (const item of extracted) {
      const fgsMatch = fgsMap.get(item.barcode);
      const locMatch = locMap.get(item.barcode);
      const tyre = tyreMap.get(item.pid2);
      const resolvedTyreName =
        tyre?.tyreName || fgsMatch?.tyreName || locMatch?.tyreName || "";
      const resolvedPid2 =
        tyre?.pid2?.trim().toUpperCase() ||
        fgsMatch?.pid2?.trim().toUpperCase() ||
        locMatch?.pid2?.trim().toUpperCase() ||
        item.pid2;

      if (existingRepairSet.has(item.barcode)) {
        outcomes.push({
          barcode: item.barcode,
          pid2: resolvedPid2,
          tyreName: resolvedTyreName,
          removedFromFgs: false,
          removedFromLocation: null,
          result: "duplicate",
          message: "Already scanned in REPAIR.",
        });
        continue;
      }

      if (!tyre && !fgsMatch && !locMatch) {
        outcomes.push({
          barcode: item.barcode,
          pid2: item.pid2,
          tyreName: "",
          removedFromFgs: false,
          removedFromLocation: null,
          result: "unknown_pid",
          message: `PID2 "${item.pid2}" not found in ORDER BALANCE, FGS, or LOCATION.`,
        });
        continue;
      }

      const removedFromFgs = Boolean(fgsMatch);
      const removedFromLocation = locMatch?.location || null;
      if (removedFromFgs) fgsBarcodesToRemove.push(item.barcode);
      if (removedFromLocation) locBarcodesToRemove.push(item.barcode);

      const sources: string[] = [];
      if (removedFromFgs) sources.push("FGS");
      if (removedFromLocation) sources.push(`LOCATION (${removedFromLocation})`);

      const message =
        sources.length > 0
          ? `Removed from ${sources.join(" & ")} → Transfer to REPAIR`
          : "Transfer to REPAIR (Not in FGS/LOCATION)";

      const doc: RepairScanRecord = {
        barcode: item.barcode,
        pid2: resolvedPid2,
        tyreName: resolvedTyreName,
        removedFromFgs,
        removedFromLocation,
        previousOrderName:
          fgsMatch?.matchedOrderName || locMatch?.orderName || "",
        status: "Transfer to REPAIR",
        scannedAt: now,
        scannedBy: session.user.username,
      };
      docsToInsert.push(doc);
      existingRepairSet.add(item.barcode);

      outcomes.push({
        barcode: doc.barcode,
        pid2: doc.pid2,
        tyreName: doc.tyreName,
        removedFromFgs,
        removedFromLocation,
        result: "transferred",
        message,
      });
    }

    if (fgsBarcodesToRemove.length > 0) {
      await fgsCol.deleteMany({ barcode: { $in: fgsBarcodesToRemove } });
    }
    if (locBarcodesToRemove.length > 0) {
      await locCol.deleteMany({ barcode: { $in: locBarcodesToRemove } });
    }
    if (docsToInsert.length > 0) {
      await repairCol.insertMany(docsToInsert, { ordered: false });
    }
    if (fgsBarcodesToRemove.length > 0) {
      await reallocateAllScans(db);
    }

    return NextResponse.json({
      ok: true,
      processed: outcomes.length,
      inserted: docsToInsert.length,
      removedFromFgsCount: fgsBarcodesToRemove.length,
      removedFromLocationCount: locBarcodesToRemove.length,
      outcomes,
    });
  } catch (err) {
    console.error("REPAIR POST error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to process REPAIR scan.",
      },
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
        {
          error:
            "Read-only access: deleting REPAIR scans is disabled for your account.",
        },
        { status: 403 }
      );
    }

    const db = await getDb();
    const { searchParams } = new URL(req.url);
    const barcode = searchParams.get("barcode");
    const clearAll = searchParams.get("all") === "true";

    if (clearAll) {
      await db.collection("repair_scans").deleteMany({});
      return NextResponse.json({ ok: true, clearedAll: true });
    }

    if (!barcode) {
      return NextResponse.json(
        { error: "Provide barcode or all=true." },
        { status: 400 }
      );
    }

    const res = await db
      .collection("repair_scans")
      .deleteOne({ barcode: barcode.trim().toUpperCase() });

    return NextResponse.json({
      ok: true,
      deletedCount: res.deletedCount,
    });
  } catch (err) {
    console.error("REPAIR DELETE error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to delete REPAIR scan.",
      },
      { status: 500 }
    );
  }
}
