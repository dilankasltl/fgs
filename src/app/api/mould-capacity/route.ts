import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/mongodb";
import { getSessionUser } from "@/lib/auth";
import type { TyreBalanceRow } from "@/lib/excelParser";
import { getDefaultMouldConfig, isSrtMould } from "@/lib/mouldCategories";

export const dynamic = "force-dynamic";

interface MouldSettingDoc {
  mouldKey: string;
  mouldSize: string;
  mouldsAvailable: number;
  perDayOutput: number;
  updatedBy?: string;
  updatedAt?: string;
}

function calcReqFromProdBalance(balance: number): number {
  if (!Number.isFinite(balance) || balance >= 0) return 0;
  return Math.abs(balance);
}

function roundOutput(val: number): number {
  return Math.round(val * 100) / 100;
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
      if (s.mouldKey) settingsMap.set(s.mouldKey, s);
    }

    const groups = new Map<
      string,
      {
        mouldSize: string;
        skuCount: number;
        totalReqPcs: number;
        thisMonthReqPcs: number;
        mouldsAvailable: number;
        perDayOutput: number;
        totalOutput: number;
        items: Array<{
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
        }>;
      }
    >();

    for (const t of tyres) {
      const mouldSize = (t.originalMouldSize || "").trim();
      if (!mouldSize) continue;

      const srt = isSrtMould(mouldSize);
      if (typeParam === "srt" && !srt) continue;
      if (typeParam === "pob" && srt) continue;

      const calcTotalReq = calcReqFromProdBalance(t.totalProdBalance);
      const calcThisMonthReq = calcReqFromProdBalance(t.thisMonthProdBalance);

      let group = groups.get(mouldSize);
      if (!group) {
        const key = mouldSize.toUpperCase();
        const defaults = getDefaultMouldConfig(mouldSize);
        const override = settingsMap.get(key);
        const mouldsAvailable =
          override && typeof override.mouldsAvailable === "number"
            ? override.mouldsAvailable
            : defaults.mouldsAvailable;
        const perDayOutput =
          override && typeof override.perDayOutput === "number"
            ? override.perDayOutput
            : defaults.perDayOutput;

        group = {
          mouldSize,
          skuCount: 0,
          totalReqPcs: 0,
          thisMonthReqPcs: 0,
          mouldsAvailable,
          perDayOutput,
          totalOutput: roundOutput(mouldsAvailable * perDayOutput),
          items: [],
        };
        groups.set(mouldSize, group);
      }

      group.skuCount += 1;
      group.totalReqPcs += calcTotalReq;
      group.thisMonthReqPcs += calcThisMonthReq;
      group.items.push({
        rowNum: t.rowNum,
        pid2: t.pid2,
        tyreName: t.tyreName,
        totalProdBalance: t.totalProdBalance,
        thisMonthProdBalance: t.thisMonthProdBalance,
        calcTotalReq,
        calcThisMonthReq,
        availableStock: t.availableStock,
        left: String(t.left || "-"),
        right: String(t.right || "-"),
      });
    }

    const allMoulds = Array.from(groups.values());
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
        return (
          m.mouldSize.toLowerCase().includes(q) ||
          m.items.some(
            (it) =>
              it.pid2.toLowerCase().includes(q) ||
              it.tyreName.toLowerCase().includes(q)
          )
        );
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
    const mouldSize = String(body?.mouldSize || "").trim();
    if (!mouldSize) {
      return NextResponse.json(
        { error: "mouldSize is required." },
        { status: 400 }
      );
    }

    const mouldKey = mouldSize.toUpperCase();
    const defaults = getDefaultMouldConfig(mouldSize);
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
          mouldSize,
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
      mouldSize,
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
