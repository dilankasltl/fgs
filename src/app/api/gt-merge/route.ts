import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/mongodb";
import { getSessionUser } from "@/lib/auth";
import type { LiveOrder, TyreBalanceRow } from "@/lib/excelParser";
import { extractPid2FromBarcode, normalizeBarcode } from "@/lib/barcode";
import { getFgsCountsByOrderAndPid } from "@/lib/fgsAllocator";
import {
  computeGtInspectionPending,
  type GtScanRecord,
} from "@/lib/gtAllocator";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!session.permissions.canViewGtMerge) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const db = await getDb();
    const { searchParams } = new URL(req.url);
    const q = (searchParams.get("q") || "").trim().toLowerCase();
    const statusFilter = (searchParams.get("status") || "all").trim();

    const [ordersRaw, fgsCounts, lastMerge] = await Promise.all([
      db
        .collection("orders")
        .find({}, { projection: { _id: 0 } })
        .sort({ colIndex: 1 })
        .toArray(),
      getFgsCountsByOrderAndPid(db),
      db
        .collection("gt_merge_meta")
        .findOne({ _id: "last" as unknown as never }, { projection: { _id: 0 } }),
    ]);

    const typedOrders = ordersRaw as unknown as LiveOrder[];
    const gtResult = await computeGtInspectionPending(db, typedOrders, fgsCounts);

    const enriched = [...gtResult.scans]
      .reverse() // newest first for UI display
      .map((scan) => {
        const bc = String(scan.barcode || "").trim().toUpperCase();
        const alloc = gtResult.allocationByBarcode.get(bc);
        return {
          ...scan,
          status: alloc?.status || "waiting",
          matchedOrderCol: alloc?.matchedOrderCol || null,
          matchedOrderNo: alloc?.matchedOrderNo || "",
          matchedOrderName: alloc?.matchedOrderName || "",
        };
      })
      .filter((row) => {
        if (
          statusFilter === "allocated" ||
          statusFilter === "waiting" ||
          statusFilter === "completed_in_fgs"
        ) {
          if (row.status !== statusFilter) return false;
        }
        if (q) {
          return (
            row.barcode.toLowerCase().includes(q) ||
            row.pid2.toLowerCase().includes(q) ||
            row.tyreName.toLowerCase().includes(q) ||
            row.matchedOrderName.toLowerCase().includes(q) ||
            row.matchedOrderNo.toLowerCase().includes(q)
          );
        }
        return true;
      });

    return NextResponse.json({
      stats: gtResult.stats,
      lastMerge: lastMerge || null,
      totalFiltered: enriched.length,
      records: enriched.slice(0, 500),
    });
  } catch (err) {
    console.error("GT Merge GET error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to load GT merge data.",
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
    if (!session.permissions.canViewGtMerge || !session.permissions.canEditFgs) {
      return NextResponse.json(
        {
          error:
            "Read-only access: Stock Merge with GT is disabled for your account.",
        },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const rawRows = Array.isArray(body?.rows) ? body.rows : [];
    const scopeLabel = String(body?.scopeLabel || "Custom Query").trim();

    if (rawRows.length === 0) {
      return NextResponse.json(
        {
          ok: true,
          fetchedCount: 0,
          insertedCount: 0,
          duplicateSkipped: 0,
          message: "No records returned from GT database for the selected period.",
        },
        { status: 200 }
      );
    }

    const dedupMap = new Map<string, { createDate: string; barcode: string }>();
    for (const r of rawRows) {
      const barcode = normalizeBarcode(String(r?.barcode || ""));
      if (!barcode) continue;
      if (!dedupMap.has(barcode)) {
        dedupMap.set(barcode, {
          createDate: String(r?.createDate || "").trim(),
          barcode,
        });
      }
    }

    const uniqueRows = Array.from(dedupMap.values());
    if (uniqueRows.length === 0) {
      return NextResponse.json({
        ok: true,
        fetchedCount: rawRows.length,
        insertedCount: 0,
        duplicateSkipped: 0,
      });
    }

    const db = await getDb();
    const gtCol = db.collection("gt_scans");
    const tyresCol = db.collection("tyres");

    const extracted = uniqueRows.map((row) => ({
      ...row,
      pid2: extractPid2FromBarcode(row.barcode),
    }));

    const uniquePids = Array.from(new Set(extracted.map((e) => e.pid2)));
    const pidQueryVariants = Array.from(
      new Set([...uniquePids, ...uniquePids.map((p) => p.toLowerCase())])
    );

    const matchingTyres = await tyresCol
      .find(
        { pid2: { $in: pidQueryVariants } },
        { projection: { _id: 0, pid2: 1, tyreName: 1 } }
      )
      .toArray();

    const tyreMap = new Map<string, TyreBalanceRow>();
    for (const t of matchingTyres as unknown as TyreBalanceRow[]) {
      tyreMap.set(t.pid2.trim().toUpperCase(), t);
    }

    const now = new Date().toISOString();
    const ops = extracted.map((item) => {
      const tyre = tyreMap.get(item.pid2);
      const doc: GtScanRecord = {
        barcode: item.barcode,
        pid2: tyre ? tyre.pid2.trim().toUpperCase() : item.pid2,
        tyreName: tyre ? tyre.tyreName : "",
        createDate: item.createDate || now,
        mergedAt: now,
        mergedBy: session.user.username,
        mergeScope: scopeLabel,
      };
      return {
        updateOne: {
          filter: { barcode: doc.barcode },
          update: { $setOnInsert: doc },
          upsert: true,
        },
      };
    });

    let insertedCount = 0;
    const chunkSize = 2000;
    for (let i = 0; i < ops.length; i += chunkSize) {
      const chunk = ops.slice(i, i + chunkSize);
      const res = await gtCol.bulkWrite(chunk, { ordered: false });
      insertedCount += res.upsertedCount || 0;
    }

    const duplicateSkipped = uniqueRows.length - insertedCount;

    await db.collection("gt_merge_meta").updateOne(
      { _id: "last" as unknown as never },
      {
        $set: {
          lastMergedAt: now,
          lastMergedBy: session.user.username,
          lastScope: scopeLabel,
          lastFetchedCount: rawRows.length,
          lastInsertedCount: insertedCount,
          lastDuplicateSkipped: duplicateSkipped,
        },
      },
      { upsert: true }
    );

    const [ordersRaw, fgsCounts] = await Promise.all([
      db
        .collection("orders")
        .find({}, { projection: { _id: 0 } })
        .sort({ colIndex: 1 })
        .toArray(),
      getFgsCountsByOrderAndPid(db),
    ]);
    const gtResult = await computeGtInspectionPending(
      db,
      ordersRaw as unknown as LiveOrder[],
      fgsCounts
    );

    return NextResponse.json({
      ok: true,
      fetchedCount: rawRows.length,
      uniqueFetchedCount: uniqueRows.length,
      insertedCount,
      duplicateSkipped,
      stats: gtResult.stats,
    });
  } catch (err) {
    console.error("GT Merge POST error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to merge GT records.",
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
    if (!session.permissions.canViewGtMerge || !session.permissions.canEditFgs) {
      return NextResponse.json(
        {
          error:
            "Read-only access: deleting GT merge records is disabled for your account.",
        },
        { status: 403 }
      );
    }

    const db = await getDb();
    const gtCol = db.collection("gt_scans");
    const { searchParams } = new URL(req.url);
    const barcode = (searchParams.get("barcode") || "").trim().toUpperCase();
    const clearAll = searchParams.get("all") === "true";

    if (clearAll) {
      const res = await gtCol.deleteMany({});
      return NextResponse.json({
        ok: true,
        clearedAll: true,
        deletedCount: res.deletedCount,
      });
    }

    if (barcode) {
      const res = await gtCol.deleteOne({ barcode });
      return NextResponse.json({ ok: true, deletedCount: res.deletedCount });
    }

    const body = await req.json().catch(() => null);
    if (body && Array.isArray(body.barcodes) && body.barcodes.length > 0) {
      const cleanBarcodes = Array.from(
        new Set(
          body.barcodes
            .map((b: unknown) => String(b || "").trim().toUpperCase())
            .filter(Boolean)
        )
      );
      const res = await gtCol.deleteMany({ barcode: { $in: cleanBarcodes } });
      return NextResponse.json({ ok: true, deletedCount: res.deletedCount });
    }

    return NextResponse.json(
      { error: "Provide barcode, all=true, or JSON barcodes array." },
      { status: 400 }
    );
  } catch (err) {
    console.error("GT Merge DELETE error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to delete GT records.",
      },
      { status: 500 }
    );
  }
}
