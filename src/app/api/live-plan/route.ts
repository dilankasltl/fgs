import { NextRequest, NextResponse } from "next/server";
import type { Db } from "mongodb";
import { getDb } from "@/lib/mongodb";
import { getSessionUser } from "@/lib/auth";
import type { TyreBalanceRow } from "@/lib/excelParser";
import { DEFAULT_PRESS_LINES, makeId } from "@/lib/livePlanDefaults";

export const dynamic = "force-dynamic";

export interface StoredPressDoc {
  pressId: string;
  pressName: string;
  livePid2: string;
  changingPid2: string;
  noOfTyres: number;
  startTime: string; // HH:MM
}

export interface StoredPressLineDoc {
  lineId: string;
  name: string;
  sortOrder: number;
  presses: StoredPressDoc[];
  updatedBy?: string;
  updatedAt?: string;
}

export interface MouldSlotView {
  pid2: string;
  tyreName: string;
  totalProdBalance: number | null;
  thisMonthProdBalance: number | null;
  curingTimeHours: number;
  greenTyreWeight: number;
}

export interface LivePlanPressView {
  pressId: string;
  pressName: string;
  live: MouldSlotView;
  changing: MouldSlotView;
  noOfTyres: number;
  curingTimeHours: number;
  greenTyreWeight: number;
  totalPlanTyres: number;
  totalPlanWeight: number;
  totalPlanHours: number;
  startTime: string;
  estEndTime: string;
}

export interface LivePlanLineView {
  lineId: string;
  name: string;
  sortOrder: number;
  pressCount: number;
  totalPlanTyres: number;
  totalPlanWeight: number;
  presses: LivePlanPressView[];
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function computeEstEndTime(startTime: string, hours: number): string {
  if (!startTime || !/^\d{2}:\d{2}$/.test(startTime) || hours <= 0) return "";
  const [hh, mm] = startTime.split(":").map(Number);
  const startMin = hh * 60 + mm;
  const endTotalMin = startMin + Math.round(hours * 60);
  const dayOffset = Math.floor(endTotalMin / 1440);
  const remMin = ((endTotalMin % 1440) + 1440) % 1440;
  const endH = String(Math.floor(remMin / 60)).padStart(2, "0");
  const endM = String(remMin % 60).padStart(2, "0");
  return dayOffset > 0 ? `${endH}:${endM} (+${dayOffset}d)` : `${endH}:${endM}`;
}

async function ensureSeededLines(db: Db): Promise<StoredPressLineDoc[]> {
  const col = db.collection<StoredPressLineDoc>("live_plan_lines");
  const existing = await col
    .find({}, { projection: { _id: 0 } })
    .sort({ sortOrder: 1 })
    .toArray();
  if (existing.length > 0) return existing;

  const now = new Date().toISOString();
  const docs: StoredPressLineDoc[] = DEFAULT_PRESS_LINES.map((line, lIdx) => ({
    lineId: line.lineId,
    name: line.name,
    sortOrder: lIdx + 1,
    presses: line.presses.map((pName, pIdx) => ({
      pressId: `${line.lineId}-p${pIdx + 1}`,
      pressName: pName,
      livePid2: "",
      changingPid2: "",
      noOfTyres: 5,
      startTime: "",
    })),
    updatedBy: "system",
    updatedAt: now,
  }));

  await col.insertMany(docs, { ordered: true });
  return docs;
}

export async function GET() {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!session.permissions.canViewPlanning) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const db = await getDb();
    const [rawLines, tyres] = await Promise.all([
      ensureSeededLines(db),
      db
        .collection<TyreBalanceRow>("tyres")
        .find(
          { pid2: { $nin: ["", null as unknown as string] } },
          {
            projection: {
              _id: 0,
              pid2: 1,
              tyreName: 1,
              totalProdBalance: 1,
              thisMonthProdBalance: 1,
              curingTimeHours: 1,
              greenTyreWeight: 1,
              originalMouldSize: 1,
            },
          }
        )
        .sort({ rowNum: 1 })
        .toArray() as unknown as Promise<TyreBalanceRow[]>,
    ]);

    const byPid = new Map<string, TyreBalanceRow>();
    const catalog = [];
    for (const t of tyres) {
      const pidKey = (t.pid2 || "").trim().toUpperCase();
      if (!pidKey || byPid.has(pidKey)) continue;
      byPid.set(pidKey, t);
      catalog.push({
        pid2: t.pid2.trim(),
        tyreName: (t.tyreName || "").trim(),
        totalProdBalance: t.totalProdBalance ?? 0,
        thisMonthProdBalance: t.thisMonthProdBalance ?? 0,
        curingTimeHours: round2(t.curingTimeHours ?? 0),
        greenTyreWeight: round3(t.greenTyreWeight ?? 0),
        originalMouldSize: (t.originalMouldSize || "").trim(),
      });
    }

    function resolveSlot(pid2Raw: string): MouldSlotView {
      const trimmed = (pid2Raw || "").trim();
      if (!trimmed) {
        return {
          pid2: "",
          tyreName: "",
          totalProdBalance: null,
          thisMonthProdBalance: null,
          curingTimeHours: 0,
          greenTyreWeight: 0,
        };
      }
      const match = byPid.get(trimmed.toUpperCase());
      if (!match) {
        return {
          pid2: trimmed,
          tyreName: "Not found in sheet",
          totalProdBalance: null,
          thisMonthProdBalance: null,
          curingTimeHours: 0,
          greenTyreWeight: 0,
        };
      }
      return {
        pid2: match.pid2.trim(),
        tyreName: (match.tyreName || "").trim(),
        totalProdBalance: match.totalProdBalance ?? 0,
        thisMonthProdBalance: match.thisMonthProdBalance ?? 0,
        curingTimeHours: round2(match.curingTimeHours ?? 0),
        greenTyreWeight: round3(match.greenTyreWeight ?? 0),
      };
    }

    const lines: LivePlanLineView[] = rawLines.map((line) => {
      let lineTotalTyres = 0;
      let lineTotalWeight = 0;

      const presses: LivePlanPressView[] = (line.presses || []).map((p) => {
        const live = resolveSlot(p.livePid2);
        const changing = resolveSlot(p.changingPid2);
        const noOfTyres =
          typeof p.noOfTyres === "number" && p.noOfTyres >= 0 ? p.noOfTyres : 5;

        const curingTimeHours = live.curingTimeHours;
        const greenTyreWeight = live.greenTyreWeight;

        const totalPlanTyres = live.pid2 ? noOfTyres : 0;
        const totalPlanWeight = live.pid2
          ? round2(totalPlanTyres * greenTyreWeight)
          : 0;
        const totalPlanHours = live.pid2
          ? round2(totalPlanTyres * curingTimeHours)
          : 0;
        const estEndTime = computeEstEndTime(p.startTime || "", totalPlanHours);

        lineTotalTyres += totalPlanTyres;
        lineTotalWeight = round2(lineTotalWeight + totalPlanWeight);

        return {
          pressId: p.pressId,
          pressName: p.pressName,
          live,
          changing,
          noOfTyres,
          curingTimeHours,
          greenTyreWeight,
          totalPlanTyres,
          totalPlanWeight,
          totalPlanHours,
          startTime: p.startTime || "",
          estEndTime,
        };
      });

      return {
        lineId: line.lineId,
        name: line.name,
        sortOrder: line.sortOrder,
        pressCount: presses.length,
        totalPlanTyres: lineTotalTyres,
        totalPlanWeight: lineTotalWeight,
        presses,
      };
    });

    const summary = {
      totalLines: lines.length,
      totalPresses: lines.reduce((s, l) => s + l.pressCount, 0),
      runningAssigned: lines.reduce(
        (s, l) => s + l.presses.filter((p) => Boolean(p.live.pid2)).length,
        0
      ),
      changingAssigned: lines.reduce(
        (s, l) => s + l.presses.filter((p) => Boolean(p.changing.pid2)).length,
        0
      ),
      totalPlanTyres: lines.reduce((s, l) => s + l.totalPlanTyres, 0),
      totalPlanWeight: round2(
        lines.reduce((s, l) => s + l.totalPlanWeight, 0)
      ),
    };

    return NextResponse.json({
      summary,
      lines,
      catalog,
    });
  } catch (err) {
    console.error("Live Plan GET error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to load Live Plan.",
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
    if (!session.permissions.canEditPlanning) {
      return NextResponse.json(
        { error: "Only Admin and Avishka (Planning) can edit LIVE PLAN." },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const action = String(body?.action || "").trim();
    const db = await getDb();
    await ensureSeededLines(db);
    const col = db.collection<StoredPressLineDoc>("live_plan_lines");
    const now = new Date().toISOString();

    if (action === "add_line") {
      const name = String(body?.name || "").trim();
      if (!name) {
        return NextResponse.json(
          { error: "Press Line name is required." },
          { status: 400 }
        );
      }
      const last = await col.find({}).sort({ sortOrder: -1 }).limit(1).toArray();
      const nextSort = (last[0]?.sortOrder ?? 0) + 1;
      const lineId = makeId("line");
      await col.insertOne({
        lineId,
        name,
        sortOrder: nextSort,
        presses: [],
        updatedBy: session.user.username,
        updatedAt: now,
      });
      return NextResponse.json({ ok: true, lineId });
    }

    if (action === "rename_line") {
      const lineId = String(body?.lineId || "").trim();
      const name = String(body?.name || "").trim();
      if (!lineId || !name) {
        return NextResponse.json(
          { error: "lineId and name are required." },
          { status: 400 }
        );
      }
      await col.updateOne(
        { lineId },
        { $set: { name, updatedBy: session.user.username, updatedAt: now } }
      );
      return NextResponse.json({ ok: true });
    }

    if (action === "delete_line") {
      const lineId = String(body?.lineId || "").trim();
      if (!lineId) {
        return NextResponse.json(
          { error: "lineId is required." },
          { status: 400 }
        );
      }
      await col.deleteOne({ lineId });
      return NextResponse.json({ ok: true });
    }

    if (action === "add_press") {
      const lineId = String(body?.lineId || "").trim();
      const pressName = String(body?.pressName || "").trim();
      if (!lineId || !pressName) {
        return NextResponse.json(
          { error: "lineId and pressName are required." },
          { status: 400 }
        );
      }
      const pressId = makeId("press");
      await col.updateOne(
        { lineId },
        {
          $push: {
            presses: {
              pressId,
              pressName,
              livePid2: "",
              changingPid2: "",
              noOfTyres: 5,
              startTime: "",
            },
          },
          $set: { updatedBy: session.user.username, updatedAt: now },
        }
      );
      return NextResponse.json({ ok: true, pressId });
    }

    if (action === "delete_press") {
      const lineId = String(body?.lineId || "").trim();
      const pressId = String(body?.pressId || "").trim();
      if (!lineId || !pressId) {
        return NextResponse.json(
          { error: "lineId and pressId are required." },
          { status: 400 }
        );
      }
      await col.updateOne(
        { lineId },
        {
          $pull: { presses: { pressId } },
          $set: { updatedBy: session.user.username, updatedAt: now },
        }
      );
      return NextResponse.json({ ok: true });
    }

    if (action === "update_press") {
      const lineId = String(body?.lineId || "").trim();
      const pressId = String(body?.pressId || "").trim();
      if (!lineId || !pressId) {
        return NextResponse.json(
          { error: "lineId and pressId are required." },
          { status: 400 }
        );
      }

      const lineDoc = await col.findOne({ lineId });
      if (!lineDoc) {
        return NextResponse.json({ error: "Press line not found." }, { status: 404 });
      }
      const existingPress = lineDoc.presses.find((p) => p.pressId === pressId);
      if (!existingPress) {
        return NextResponse.json({ error: "Press not found." }, { status: 404 });
      }

      const updated: StoredPressDoc = { ...existingPress };

      if (body?.pressName !== undefined) {
        const pn = String(body.pressName).trim();
        if (!pn) {
          return NextResponse.json(
            { error: "Press name cannot be empty." },
            { status: 400 }
          );
        }
        updated.pressName = pn;
      }
      if (body?.livePid2 !== undefined) {
        updated.livePid2 = String(body.livePid2).trim();
      }
      if (body?.changingPid2 !== undefined) {
        updated.changingPid2 = String(body.changingPid2).trim();
      }
      if (body?.noOfTyres !== undefined) {
        const n = Number(body.noOfTyres);
        if (!Number.isFinite(n) || n < 0) {
          return NextResponse.json(
            { error: "No of Tyre must be 0 or greater." },
            { status: 400 }
          );
        }
        updated.noOfTyres = n;
      }
      if (body?.startTime !== undefined) {
        updated.startTime = String(body.startTime).trim();
      }

      await col.updateOne(
        { lineId, "presses.pressId": pressId },
        {
          $set: {
            "presses.$": updated,
            updatedBy: session.user.username,
            updatedAt: now,
          },
        }
      );
      return NextResponse.json({ ok: true, press: updated });
    }

    if (action === "swap_to_live") {
      const lineId = String(body?.lineId || "").trim();
      const pressId = String(body?.pressId || "").trim();
      const lineDoc = await col.findOne({ lineId });
      const existingPress = lineDoc?.presses.find((p) => p.pressId === pressId);
      if (!existingPress) {
        return NextResponse.json({ error: "Press not found." }, { status: 404 });
      }
      if (!existingPress.changingPid2) {
        return NextResponse.json(
          { error: "MOULD CHANGING PID2 is empty." },
          { status: 400 }
        );
      }
      const updated: StoredPressDoc = {
        ...existingPress,
        livePid2: existingPress.changingPid2,
        changingPid2: "",
      };
      await col.updateOne(
        { lineId, "presses.pressId": pressId },
        {
          $set: {
            "presses.$": updated,
            updatedBy: session.user.username,
            updatedAt: now,
          },
        }
      );
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
  } catch (err) {
    console.error("Live Plan POST error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to update Live Plan.",
      },
      { status: 500 }
    );
  }
}
