import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/mongodb";
import type { TyreBalanceRow } from "@/lib/excelParser";
import { getSessionUser } from "@/lib/auth";
import {
  normalizeBarcode,
  parseBarcodeInput,
  replacePid2InBarcode,
} from "@/lib/barcode";
import { reallocateAllScans } from "@/lib/fgsAllocator";

export const dynamic = "force-dynamic";

export interface RebandRecord {
  oldBarcode: string;
  oldPid2: string;
  oldTyreName: string;
  newBarcode: string;
  newPid2: string;
  newTyreName: string;
  updatedCollections: string[];
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string;
}

let rebandIndexesReady = false;

async function ensureRebandIndexes() {
  if (rebandIndexesReady) return;
  const db = await getDb();
  const col = db.collection("reband_records");
  await col.createIndex({ oldBarcode: 1 }, { unique: true }).catch(() => {});
  await col.createIndex({ newBarcode: 1 }).catch(() => {});
  rebandIndexesReady = true;
}

export async function GET(req: NextRequest) {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!session.permissions.canViewReband) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const db = await getDb();
    await ensureRebandIndexes();

    const { searchParams } = new URL(req.url);
    const q = (searchParams.get("q") || "").trim();

    const filter: Record<string, unknown> = {};
    if (q) {
      const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.$or = [
        { oldBarcode: { $regex: escaped, $options: "i" } },
        { newBarcode: { $regex: escaped, $options: "i" } },
        { oldPid2: { $regex: escaped, $options: "i" } },
        { newPid2: { $regex: escaped, $options: "i" } },
        { oldTyreName: { $regex: escaped, $options: "i" } },
        { newTyreName: { $regex: escaped, $options: "i" } },
      ];
    }

    const rebandCol = db.collection("reband_records");
    const [records, totalCount, tyres] = await Promise.all([
      rebandCol
        .find(filter, { projection: { _id: 0 } })
        .sort({ updatedAt: -1, createdAt: -1 })
        .limit(500)
        .toArray(),
      rebandCol.countDocuments({}),
      db
        .collection<TyreBalanceRow>("tyres")
        .find(
          { pid2: { $nin: ["", null as unknown as string] } },
          { projection: { _id: 0, pid2: 1, tyreName: 1 } }
        )
        .sort({ rowNum: 1 })
        .toArray(),
    ]);

    const seenPids = new Set<string>();
    const catalog: Array<{ pid2: string; tyreName: string }> = [];
    for (const t of tyres) {
      const p2 = (t.pid2 || "").trim().toUpperCase();
      if (!p2 || seenPids.has(p2)) continue;
      seenPids.add(p2);
      catalog.push({ pid2: p2, tyreName: (t.tyreName || "").trim() });
    }

    return NextResponse.json({
      records,
      totalCount,
      catalog,
    });
  } catch (err) {
    console.error("REBAND GET error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to load REBAND data.",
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
    if (!session.permissions.canViewReband || !session.permissions.canEditFgs) {
      return NextResponse.json(
        { error: "Access denied: REBAND editing is disabled for your account." },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const rawBarcodes = body?.barcodes ?? body?.oldBarcode ?? body?.barcode ?? "";
    const rawNewPid2 =
      typeof body?.newPid2 === "string" ? body.newPid2.trim().toUpperCase() : "";

    const barcodes = parseBarcodeInput(rawBarcodes);
    if (barcodes.length === 0) {
      return NextResponse.json(
        { error: "Please scan or enter a barcode." },
        { status: 400 }
      );
    }
    if (!rawNewPid2) {
      return NextResponse.json(
        { error: "Please enter or select the new PID2." },
        { status: 400 }
      );
    }

    const db = await getDb();
    await ensureRebandIndexes();

    const tyresCol = db.collection<TyreBalanceRow>("tyres");
    const rebandCol = db.collection("reband_records");

    const newTyreDoc = await tyresCol.findOne(
      { pid2: { $in: [rawNewPid2, rawNewPid2.toLowerCase()] } },
      { projection: { _id: 0, pid2: 1, tyreName: 1 } }
    );
    if (!newTyreDoc) {
      return NextResponse.json(
        { error: `New PID2 "${rawNewPid2}" not found in ORDER BALANCE.` },
        { status: 404 }
      );
    }
    const resolvedNewPid2 = newTyreDoc.pid2.trim().toUpperCase();
    const resolvedNewTyreName = (newTyreDoc.tyreName || "").trim();

    const parsedItems = barcodes.map((bc) =>
      replacePid2InBarcode(bc, resolvedNewPid2)
    );
    const oldPids = Array.from(new Set(parsedItems.map((p) => p.oldPid2)));
    const oldPidVariants = Array.from(
      new Set([...oldPids, ...oldPids.map((p) => p.toLowerCase())])
    );

    const [existingByOld, existingByNew, oldTyreDocs] = await Promise.all([
      rebandCol
        .find(
          { oldBarcode: { $in: parsedItems.map((p) => p.oldBarcode) } },
          { projection: { _id: 0, oldBarcode: 1, newBarcode: 1 } }
        )
        .toArray(),
      rebandCol
        .find(
          { newBarcode: { $in: parsedItems.map((p) => p.newBarcode) } },
          { projection: { _id: 0, oldBarcode: 1, newBarcode: 1 } }
        )
        .toArray(),
      tyresCol
        .find(
          { pid2: { $in: oldPidVariants } },
          { projection: { _id: 0, pid2: 1, tyreName: 1 } }
        )
        .toArray(),
    ]);

    const dupOldSet = new Set(
      existingByOld.map((d) => String(d.oldBarcode).toUpperCase())
    );
    const dupNewSet = new Set(
      existingByNew.map((d) => String(d.newBarcode).toUpperCase())
    );
    const oldTyreMap = new Map<string, string>();
    for (const t of oldTyreDocs) {
      oldTyreMap.set(t.pid2.trim().toUpperCase(), (t.tyreName || "").trim());
    }

    const now = new Date().toISOString();
    const insertedRecords: RebandRecord[] = [];
    const skipped: Array<{ barcode: string; reason: string }> = [];
    let fgsUpdatedAny = false;

    for (const item of parsedItems) {
      if (dupOldSet.has(item.oldBarcode)) {
        skipped.push({
          barcode: item.oldBarcode,
          reason: "Already rebanded (use Edit to update).",
        });
        continue;
      }
      if (dupNewSet.has(item.newBarcode)) {
        skipped.push({
          barcode: item.oldBarcode,
          reason: `New barcode ${item.newBarcode} already exists in REBAND.`,
        });
        continue;
      }

      const updatedCollections: string[] = [];

      // Propagate barcode/PID2 update if oldBarcode currently exists in FGS, LOCATION, or REPAIR
      const [fgsRes, locRes, repRes] = await Promise.all([
        db.collection("fgs_scans").updateOne(
          { barcode: item.oldBarcode },
          {
            $set: {
              barcode: item.newBarcode,
              pid2: resolvedNewPid2,
              tyreName: resolvedNewTyreName,
            },
          }
        ),
        db.collection("fgs_locations").updateOne(
          { barcode: item.oldBarcode },
          {
            $set: {
              barcode: item.newBarcode,
              pid2: resolvedNewPid2,
              tyreName: resolvedNewTyreName,
            },
          }
        ),
        db.collection("repair_scans").updateOne(
          { barcode: item.oldBarcode },
          {
            $set: {
              barcode: item.newBarcode,
              pid2: resolvedNewPid2,
              tyreName: resolvedNewTyreName,
            },
          }
        ),
      ]);

      if (fgsRes.modifiedCount > 0) {
        updatedCollections.push("FGS");
        fgsUpdatedAny = true;
      }
      if (locRes.modifiedCount > 0) updatedCollections.push("LOCATION");
      if (repRes.modifiedCount > 0) updatedCollections.push("REPAIR");

      const rec: RebandRecord = {
        oldBarcode: item.oldBarcode,
        oldPid2: item.oldPid2,
        oldTyreName: oldTyreMap.get(item.oldPid2) || "",
        newBarcode: item.newBarcode,
        newPid2: resolvedNewPid2,
        newTyreName: resolvedNewTyreName,
        updatedCollections,
        createdAt: now,
        createdBy: session.user.username,
        updatedAt: now,
        updatedBy: session.user.username,
      };
      insertedRecords.push(rec);
      dupOldSet.add(item.oldBarcode);
      dupNewSet.add(item.newBarcode);
    }

    if (insertedRecords.length > 0) {
      await rebandCol.insertMany(insertedRecords, { ordered: false });
    }
    if (fgsUpdatedAny) {
      await reallocateAllScans(db);
    }

    if (insertedRecords.length === 0 && skipped.length > 0) {
      return NextResponse.json(
        { error: skipped[0].reason, skipped },
        { status: 409 }
      );
    }

    return NextResponse.json({
      ok: true,
      insertedCount: insertedRecords.length,
      inserted: insertedRecords,
      skipped,
    });
  } catch (err) {
    console.error("REBAND POST error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to save REBAND record.",
      },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!session.permissions.canViewReband || !session.permissions.canEditFgs) {
      return NextResponse.json(
        { error: "Access denied: REBAND editing is disabled for your account." },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const oldBarcode = normalizeBarcode(String(body?.oldBarcode || ""));
    const rawNewPid2 = normalizeBarcode(String(body?.newPid2 || ""));

    if (!oldBarcode || !rawNewPid2) {
      return NextResponse.json(
        { error: "oldBarcode and newPid2 are required." },
        { status: 400 }
      );
    }

    const db = await getDb();
    const rebandCol = db.collection<RebandRecord>("reband_records");
    const existing = await rebandCol.findOne(
      { oldBarcode },
      { projection: { _id: 0 } }
    );
    if (!existing) {
      return NextResponse.json(
        { error: `REBAND record for "${oldBarcode}" not found.` },
        { status: 404 }
      );
    }

    const newTyreDoc = await db.collection<TyreBalanceRow>("tyres").findOne(
      { pid2: { $in: [rawNewPid2, rawNewPid2.toLowerCase()] } },
      { projection: { _id: 0, pid2: 1, tyreName: 1 } }
    );
    if (!newTyreDoc) {
      return NextResponse.json(
        { error: `New PID2 "${rawNewPid2}" not found in ORDER BALANCE.` },
        { status: 404 }
      );
    }

    const resolvedNewPid2 = newTyreDoc.pid2.trim().toUpperCase();
    const resolvedNewTyreName = (newTyreDoc.tyreName || "").trim();
    const { newBarcode: nextNewBarcode } = replacePid2InBarcode(
      oldBarcode,
      resolvedNewPid2
    );

    const collision = await rebandCol.findOne({
      oldBarcode: { $ne: oldBarcode },
      newBarcode: nextNewBarcode,
    });
    if (collision) {
      return NextResponse.json(
        {
          error: `New barcode "${nextNewBarcode}" is already used by another REBAND record.`,
        },
        { status: 409 }
      );
    }

    const prevNewBarcode = existing.newBarcode;
    const updatedSet = new Set(existing.updatedCollections || []);

    const [fgsRes, locRes, repRes] = await Promise.all([
      db.collection("fgs_scans").updateOne(
        { barcode: { $in: [prevNewBarcode, oldBarcode] } },
        {
          $set: {
            barcode: nextNewBarcode,
            pid2: resolvedNewPid2,
            tyreName: resolvedNewTyreName,
          },
        }
      ),
      db.collection("fgs_locations").updateOne(
        { barcode: { $in: [prevNewBarcode, oldBarcode] } },
        {
          $set: {
            barcode: nextNewBarcode,
            pid2: resolvedNewPid2,
            tyreName: resolvedNewTyreName,
          },
        }
      ),
      db.collection("repair_scans").updateOne(
        { barcode: { $in: [prevNewBarcode, oldBarcode] } },
        {
          $set: {
            barcode: nextNewBarcode,
            pid2: resolvedNewPid2,
            tyreName: resolvedNewTyreName,
          },
        }
      ),
    ]);

    if (fgsRes.modifiedCount > 0) {
      updatedSet.add("FGS");
      await reallocateAllScans(db);
    }
    if (locRes.modifiedCount > 0) updatedSet.add("LOCATION");
    if (repRes.modifiedCount > 0) updatedSet.add("REPAIR");

    const now = new Date().toISOString();
    const updatedCollections = Array.from(updatedSet);

    await rebandCol.updateOne(
      { oldBarcode },
      {
        $set: {
          newBarcode: nextNewBarcode,
          newPid2: resolvedNewPid2,
          newTyreName: resolvedNewTyreName,
          updatedCollections,
          updatedAt: now,
          updatedBy: session.user.username,
        },
      }
    );

    return NextResponse.json({
      ok: true,
      record: {
        ...existing,
        newBarcode: nextNewBarcode,
        newPid2: resolvedNewPid2,
        newTyreName: resolvedNewTyreName,
        updatedCollections,
        updatedAt: now,
        updatedBy: session.user.username,
      },
    });
  } catch (err) {
    console.error("REBAND PUT error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to update REBAND record.",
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
    if (!session.permissions.canViewReband || !session.permissions.canEditFgs) {
      return NextResponse.json(
        { error: "Access denied: deleting REBAND records is disabled." },
        { status: 403 }
      );
    }

    const db = await getDb();
    const rebandCol = db.collection<RebandRecord>("reband_records");
    const { searchParams } = new URL(req.url);
    const oldBarcode = normalizeBarcode(searchParams.get("oldBarcode") || "");

    if (!oldBarcode) {
      return NextResponse.json(
        { error: "oldBarcode query parameter is required." },
        { status: 400 }
      );
    }

    const existing = await rebandCol.findOne(
      { oldBarcode },
      { projection: { _id: 0 } }
    );
    if (!existing) {
      return NextResponse.json(
        { error: `REBAND record for "${oldBarcode}" not found.` },
        { status: 404 }
      );
    }

    // Revert synced barcode in FGS / LOCATION / REPAIR back to original if still present
    const [fgsRes] = await Promise.all([
      db.collection("fgs_scans").updateOne(
        { barcode: existing.newBarcode },
        {
          $set: {
            barcode: existing.oldBarcode,
            pid2: existing.oldPid2,
            tyreName: existing.oldTyreName,
          },
        }
      ),
      db.collection("fgs_locations").updateOne(
        { barcode: existing.newBarcode },
        {
          $set: {
            barcode: existing.oldBarcode,
            pid2: existing.oldPid2,
            tyreName: existing.oldTyreName,
          },
        }
      ),
      db.collection("repair_scans").updateOne(
        { barcode: existing.newBarcode },
        {
          $set: {
            barcode: existing.oldBarcode,
            pid2: existing.oldPid2,
            tyreName: existing.oldTyreName,
          },
        }
      ),
    ]);

    if (fgsRes.modifiedCount > 0) {
      await reallocateAllScans(db);
    }

    await rebandCol.deleteOne({ oldBarcode });

    return NextResponse.json({
      ok: true,
      deletedOldBarcode: oldBarcode,
    });
  } catch (err) {
    console.error("REBAND DELETE error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to delete REBAND record.",
      },
      { status: 500 }
    );
  }
}
