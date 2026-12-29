import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/mongodb";
import { getSessionUser } from "@/lib/auth";
import type { TyreBalanceRow } from "@/lib/excelParser";
import { isSrtMould } from "@/lib/mouldCategories";

export const dynamic = "force-dynamic";

function calcReqFromProdBalance(balance: number): number {
  if (!Number.isFinite(balance) || balance >= 0) return 0;
  return Math.abs(balance);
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
    const tyres = (await db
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
      .toArray()) as unknown as TyreBalanceRow[];

    const groups = new Map<
      string,
      {
        mouldSize: string;
        skuCount: number;
        totalReqPcs: number;
        thisMonthReqPcs: number;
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
        group = {
          mouldSize,
          skuCount: 0,
          totalReqPcs: 0,
          thisMonthReqPcs: 0,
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
