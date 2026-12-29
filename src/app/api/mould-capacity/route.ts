import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/mongodb";
import { getSessionUser } from "@/lib/auth";
import type { TyreBalanceRow } from "@/lib/excelParser";
import {
  getDefaultMouldConfig,
  getPobGroupByKey,
  getPobGroupForSize,
  isSrtMould,
  normalizeMouldKey,
  POB_MOULD_DEFAULTS,
} from "@/lib/mouldCategories";

export const dynamic = "force-dynamic";

interface MouldSettingDoc {
  mouldKey: string;
  mouldSize: string;
  mouldsAvailable: number;
  perDayOutput: number;
  updatedBy?: string;
  updatedAt?: string;
}

interface MouldItemDto {
  rowNum: number;
  pid2: string;
  tyreName: string;
  totalProdBalance: number;
  thisMonthProdBalance: number;
  calcTotalReq: number;
  calcThisMonthReq: number;
  availableStock: number;
  left: string;
  right: string;
}

interface PobSizeRowDto {
  sizeName: string;
  skuCount: number;
  totalReqPcs: number;
  thisMonthReqPcs: number;
  items: MouldItemDto[];
}

interface MouldGroupDto {
  settingKey: string;
  mouldSize: string;
  skuCount: number;
  totalReqPcs: number;
  thisMonthReqPcs: number;
  mouldsAvailable: number;
  perDayOutput: number;
  totalOutput: number;
  items: MouldItemDto[];
  sizeRows?: PobSizeRowDto[];
}

function calcReqFromProdBalance(balance: number): number {
  if (!Number.isFinite(balance) || balance >= 0) return 0;
  return Math.abs(balance);
}

function roundOutput(val: number): number {
  return Math.round(val * 100) / 100;
}

function toMouldItem(t: TyreBalanceRow): MouldItemDto {
  return {
    rowNum: t.rowNum,
    pid2: t.pid2,
    tyreName: t.tyreName,
    totalProdBalance: t.totalProdBalance,
    thisMonthProdBalance: t.thisMonthProdBalance,
    calcTotalReq: calcReqFromProdBalance(t.totalProdBalance),
    calcThisMonthReq: calcReqFromProdBalance(t.thisMonthProdBalance),
    availableStock: t.availableStock,
    left: String(t.left || "-"),
    right: String(t.right || "-"),
  };
}

function resolveAvailableAndOutput(
  settingKey: string,
  defaultAvail: number,
  defaultPerDay: number,
  settingsMap: Map<string, MouldSettingDoc>
): { mouldsAvailable: number; perDayOutput: number; totalOutput: number } {
  const override = settingsMap.get(settingKey);
  const mouldsAvailable =
    override && typeof override.mouldsAvailable === "number"
      ? override.mouldsAvailable
      : defaultAvail;
  const perDayOutput =
    override && typeof override.perDayOutput === "number"
      ? override.perDayOutput
      : defaultPerDay;
  return {
    mouldsAvailable,
    perDayOutput,
    totalOutput: roundOutput(mouldsAvailable * perDayOutput),
  };
}

function buildPobGroups(
  tyres: TyreBalanceRow[],
  settingsMap: Map<string, MouldSettingDoc>
): MouldGroupDto[] {
  // Bucket tyres by normalized POB size string from Excel QP column
  const itemsBySize = new Map<
    string,
    { rawSize: string; items: MouldItemDto[] }
  >();
  for (const t of tyres) {
    const rawSize = (t.originalMouldSize || "").trim();
    if (!rawSize || isSrtMould(rawSize)) continue;
    const norm = normalizeMouldKey(rawSize);
    let entry = itemsBySize.get(norm);
    if (!entry) {
      entry = { rawSize, items: [] };
      itemsBySize.set(norm, entry);
    }
    entry.items.push(toMouldItem(t));
  }

  const matchedSizeKeys = new Set<string>();
  const result: MouldGroupDto[] = [];

  for (const def of POB_MOULD_DEFAULTS) {
    const settingKey = def.groupKey.toUpperCase();
    const { mouldsAvailable, perDayOutput, totalOutput } =
      resolveAvailableAndOutput(
        settingKey,
        def.mouldsAvailable,
        def.perDayOutput,
        settingsMap
      );

    let groupSkuCount = 0;
    let groupTotalReq = 0;
    let groupThisMonthReq = 0;

    const sizeRows: PobSizeRowDto[] = def.sizes.map((sizeName) => {
      const norm = normalizeMouldKey(sizeName);
      matchedSizeKeys.add(norm);
      const bucket = itemsBySize.get(norm);
      const items = bucket ? bucket.items : [];
      const totalReqPcs = items.reduce((s, it) => s + it.calcTotalReq, 0);
      const thisMonthReqPcs = items.reduce(
        (s, it) => s + it.calcThisMonthReq,
        0
      );
      groupSkuCount += items.length;
      groupTotalReq += totalReqPcs;
      groupThisMonthReq += thisMonthReqPcs;
      return {
        sizeName,
        skuCount: items.length,
        totalReqPcs,
        thisMonthReqPcs,
        items,
      };
    });

    result.push({
      settingKey,
      mouldSize: def.originalMould,
      skuCount: groupSkuCount,
      totalReqPcs: groupTotalReq,
      thisMonthReqPcs: groupThisMonthReq,
      mouldsAvailable,
      perDayOutput,
      totalOutput,
      items: sizeRows.flatMap((sr) => sr.items),
      sizeRows,
    });
  }

  // Fallback for any Excel POB sizes not yet in POB_MOULD_DEFAULTS
  for (const [norm, bucket] of itemsBySize.entries()) {
    if (matchedSizeKeys.has(norm) || getPobGroupForSize(norm)) continue;
    const settingKey = `POB:${norm}`;
    const { mouldsAvailable, perDayOutput, totalOutput } =
      resolveAvailableAndOutput(settingKey, 0, 0, settingsMap);
    const totalReqPcs = bucket.items.reduce((s, it) => s + it.calcTotalReq, 0);
    const thisMonthReqPcs = bucket.items.reduce(
      (s, it) => s + it.calcThisMonthReq,
      0
    );

    result.push({
      settingKey,
      mouldSize: bucket.rawSize,
      skuCount: bucket.items.length,
      totalReqPcs,
      thisMonthReqPcs,
      mouldsAvailable,
      perDayOutput,
      totalOutput,
      items: bucket.items,
      sizeRows: [
        {
          sizeName: bucket.rawSize,
          skuCount: bucket.items.length,
          totalReqPcs,
          thisMonthReqPcs,
          items: bucket.items,
        },
      ],
    });
  }

  return result;
}

function buildSrtGroups(
  tyres: TyreBalanceRow[],
  settingsMap: Map<string, MouldSettingDoc>,
  typeParam: string
): MouldGroupDto[] {
  const groups = new Map<string, MouldGroupDto>();

  for (const t of tyres) {
    const mouldSize = (t.originalMouldSize || "").trim();
    if (!mouldSize) continue;

    const srt = isSrtMould(mouldSize);
    if (typeParam === "srt" && !srt) continue;

    const item = toMouldItem(t);
    let group = groups.get(mouldSize);
    if (!group) {
      const settingKey = mouldSize.toUpperCase();
      const defaults = getDefaultMouldConfig(mouldSize);
      const { mouldsAvailable, perDayOutput, totalOutput } =
        resolveAvailableAndOutput(
          settingKey,
          defaults.mouldsAvailable,
          defaults.perDayOutput,
          settingsMap
        );

      group = {
        settingKey,
        mouldSize,
        skuCount: 0,
        totalReqPcs: 0,
        thisMonthReqPcs: 0,
        mouldsAvailable,
        perDayOutput,
        totalOutput,
        items: [],
      };
      groups.set(mouldSize, group);
    }

    group.skuCount += 1;
    group.totalReqPcs += item.calcTotalReq;
    group.thisMonthReqPcs += item.calcThisMonthReq;
    group.items.push(item);
  }

  return Array.from(groups.values());
}

export async function GET(req: NextRequest) {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!session.permissions.canViewPlanning) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const q = (searchParams.get("q") || "").trim().toLowerCase();
    const onlyRequired = searchParams.get("onlyRequired") !== "false";
    const typeParam = (searchParams.get("type") || "all").trim().toLowerCase();

    const db = await getDb();
    const [tyres, customSettings] = await Promise.all([
      db
        .collection<TyreBalanceRow>("tyres")
        .find(
          { originalMouldSize: { $nin: ["", null as unknown as string] } },
          {
            projection: {
              _id: 0,
              rowNum: 1,
              pid2: 1,
              tyreName: 1,
              totalProdBalance: 1,
              thisMonthProdBalance: 1,
              availableStock: 1,
              left: 1,
              right: 1,
              originalMouldSize: 1,
            },
          }
        )
        .sort({ rowNum: 1 })
        .toArray() as unknown as Promise<TyreBalanceRow[]>,
      db
        .collection<MouldSettingDoc>("mould_settings")
        .find({}, { projection: { _id: 0 } })
        .toArray(),
    ]);

    const settingsMap = new Map<string, MouldSettingDoc>();
    for (const s of customSettings) {
      if (s.mouldKey) settingsMap.set(s.mouldKey.toUpperCase(), s);
    }

    const allMoulds =
      typeParam === "pob"
        ? buildPobGroups(tyres, settingsMap)
        : buildSrtGroups(tyres, settingsMap, typeParam);

    const totals = {
      totalMouldSizes: allMoulds.length,
      activeMouldSizes: allMoulds.filter(
        (m) => m.totalReqPcs > 0 || m.thisMonthReqPcs > 0
      ).length,
      totalReqPcs: allMoulds.reduce((s, m) => s + m.totalReqPcs, 0),
      thisMonthReqPcs: allMoulds.reduce((s, m) => s + m.thisMonthReqPcs, 0),
      totalMouldsAvailable: allMoulds.reduce(
        (s, m) => s + m.mouldsAvailable,
        0
      ),
      totalDailyOutput: roundOutput(
        allMoulds.reduce((s, m) => s + m.totalOutput, 0)
      ),
    };

    const filtered = allMoulds
      .filter((m) => {
        if (onlyRequired && m.totalReqPcs === 0 && m.thisMonthReqPcs === 0) {
          return false;
        }
        if (!q) return true;
        if (m.mouldSize.toLowerCase().includes(q)) return true;
        if (
          m.items.some(
            (it) =>
              it.pid2.toLowerCase().includes(q) ||
              it.tyreName.toLowerCase().includes(q)
          )
        ) {
          return true;
        }
        if (
          m.sizeRows?.some(
            (sr) =>
              sr.sizeName.toLowerCase().includes(q) ||
              sr.items.some(
                (it) =>
                  it.pid2.toLowerCase().includes(q) ||
                  it.tyreName.toLowerCase().includes(q)
              )
          )
        ) {
          return true;
        }
        return false;
      })
      .sort((a, b) => {
        if (b.thisMonthReqPcs !== a.thisMonthReqPcs) {
          return b.thisMonthReqPcs - a.thisMonthReqPcs;
        }
        if (b.totalReqPcs !== a.totalReqPcs) {
          return b.totalReqPcs - a.totalReqPcs;
        }
        return a.mouldSize.localeCompare(b.mouldSize);
      });

    return NextResponse.json({
      moulds: filtered,
      totals,
    });
  } catch (err) {
    console.error("Mould Capacity GET error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to load Mould Capacity.",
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
    if (!session.permissions.canEditPlanning) {
      return NextResponse.json(
        {
          error:
            "Only Admin and Avishka (Planning) can edit mould availability.",
        },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const rawSettingKey = String(body?.settingKey || "").trim();
    const rawMouldSize = String(body?.mouldSize || "").trim();
    const mouldKey = (rawSettingKey || rawMouldSize).toUpperCase();

    if (!mouldKey) {
      return NextResponse.json(
        { error: "settingKey or mouldSize is required." },
        { status: 400 }
      );
    }

    const pobDefault = getPobGroupByKey(mouldKey);
    const defaults = pobDefault
      ? {
          mouldsAvailable: pobDefault.mouldsAvailable,
          perDayOutput: pobDefault.perDayOutput,
        }
      : getDefaultMouldConfig(rawMouldSize || mouldKey);
    const storedName = pobDefault
      ? pobDefault.originalMould
      : rawMouldSize || mouldKey;

    const db = await getDb();
    const col = db.collection<MouldSettingDoc>("mould_settings");
    const existing = await col.findOne({ mouldKey });

    let mouldsAvailable =
      existing?.mouldsAvailable ?? defaults.mouldsAvailable;
    let perDayOutput = existing?.perDayOutput ?? defaults.perDayOutput;

    if (body?.mouldsAvailable !== undefined) {
      const val = Number(body.mouldsAvailable);
      if (!Number.isFinite(val) || val < 0) {
        return NextResponse.json(
          { error: "No of moulds available must be 0 or greater." },
          { status: 400 }
        );
      }
      mouldsAvailable = val;
    }

    if (body?.perDayOutput !== undefined) {
      const val = Number(body.perDayOutput);
      if (!Number.isFinite(val) || val < 0) {
        return NextResponse.json(
          { error: "Per Day 1 mould output must be 0 or greater." },
          { status: 400 }
        );
      }
      perDayOutput = val;
    }

    const now = new Date().toISOString();
    await col.updateOne(
      { mouldKey },
      {
        $set: {
          mouldKey,
          mouldSize: storedName,
          mouldsAvailable,
          perDayOutput,
          updatedBy: session.user.username,
          updatedAt: now,
        },
      },
      { upsert: true }
    );

    return NextResponse.json({
      ok: true,
      settingKey: mouldKey,
      mouldSize: storedName,
      mouldsAvailable,
      perDayOutput,
      totalOutput: roundOutput(mouldsAvailable * perDayOutput),
    });
  } catch (err) {
    console.error("Mould Capacity PUT error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to update mould setting.",
      },
      { status: 500 }
    );
  }
}
