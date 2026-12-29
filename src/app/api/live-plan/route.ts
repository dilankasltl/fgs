import { NextRequest, NextResponse } from "next/server";
import type { Db } from "mongodb";
import { getDb } from "@/lib/mongodb";
import { getSessionUser } from "@/lib/auth";
import type { TyreBalanceRow } from "@/lib/excelParser";
import { DEFAULT_PRESS_LINES, makeId } from "@/lib/livePlanDefaults";

export const dynamic = "force-dynamic";

export interface StoredMouldSlotDoc {
  slotId: string;
  livePid2: string;
  changingPid2: string;
  noOfTyres: number;
}

export interface StoredPressDoc {
  pressId: string;
  pressName: string;
  startTime: string; // HH:MM
  default4Applied?: boolean;
  slots: StoredMouldSlotDoc[];
  // Legacy fields kept optional for backward-compatible migration
  livePid2?: string;
  changingPid2?: string;
  noOfTyres?: number;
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

export interface LivePlanSlotView {
  slotId: string;
  live: MouldSlotView;
  changing: MouldSlotView;
  curingTimeHours: number;
  greenTyreWeight: number;
  noOfTyres: number;
  slotPlanTyres: number;
  slotPlanWeight: number;
  slotPlanHours: number;
}

export interface LivePlanPressView {
  pressId: string;
  pressName: string;
  startTime: string;
  estEndTime: string;
  totalPlanTyres: number;
  totalPlanWeight: number;
  maxPlanHours: number;
  slots: LivePlanSlotView[];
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

function buildDefaultSlots(pressId: string, count = 4): StoredMouldSlotDoc[] {
  return Array.from({ length: count }, (_, idx) => ({
    slotId: `${pressId}-s${idx + 1}`,
    livePid2: "",
    changingPid2: "",
    noOfTyres: 5,
  }));
}

function normalizePressSlots(p: StoredPressDoc): StoredMouldSlotDoc[] {
  if (Array.isArray(p.slots) && p.slots.length > 0) {
    return p.slots.map((s, idx) => ({
      slotId: s.slotId || `${p.pressId}-s${idx + 1}`,
      livePid2: s.livePid2 || "",
      changingPid2: s.changingPid2 || "",
      noOfTyres:
        typeof s.noOfTyres === "number" && s.noOfTyres >= 0 ? s.noOfTyres : 5,
    }));
  }
  return buildDefaultSlots(p.pressId, 4);
}

async function ensureSeededLines(db: Db): Promise<StoredPressLineDoc[]> {
  const col = db.collection<StoredPressLineDoc>("live_plan_lines");
  const existing = await col
    .find({}, { projection: { _id: 0 } })
    .sort({ sortOrder: 1 })
    .toArray();

  if (existing.length > 0) {
    for (const line of existing) {
      let lineChanged = false;
      for (const p of line.presses || []) {
        if (!Array.isArray(p.slots) || p.slots.length === 0) {
          lineChanged = true;
          p.slots = normalizePressSlots(p);
          p.default4Applied = true;
        } else if (!p.default4Applied) {
          lineChanged = true;
          if (
            p.slots.length === 1 &&
            !p.slots[0].livePid2 &&
            !p.slots[0].changingPid2
          ) {
            p.slots = buildDefaultSlots(p.pressId, 4);
          }
          p.default4Applied = true;
        }
      }
      if (lineChanged) {
        await col.updateOne(
          { lineId: line.lineId },
          { $set: { presses: line.presses } }
        );
      }
    }
    return existing;
  }

  const now = new Date().toISOString();
  const docs: StoredPressLineDoc[] = DEFAULT_PRESS_LINES.map((line, lIdx) => ({
    lineId: line.lineId,
    name: line.name,
    sortOrder: lIdx + 1,
    presses: line.presses.map((pName, pIdx) => {
      const pressId = `${line.lineId}-p${pIdx + 1}`;
      return {
        pressId,
        pressName: pName,
        startTime: "",
        default4Applied: true,
        slots: buildDefaultSlots(pressId, 4),
      };
    }),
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
    const byShortPid = new Map<string, TyreBalanceRow>();
    const catalog = [];
    for (const t of tyres) {
      const pidKey = (t.pid2 || "").trim().toUpperCase();
      if (!pidKey || byPid.has(pidKey)) continue;
      byPid.set(pidKey, t);
      const stripped = pidKey.replace(/^P-/i, "");
      if (stripped && !byShortPid.has(stripped)) {
        byShortPid.set(stripped, t);
      }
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
      const upper = trimmed.toUpperCase();
      const match =
        byPid.get(upper) ||
        byPid.get(`P-${upper}`) ||
        byShortPid.get(upper.replace(/^P-/i, ""));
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
        const rawSlots = normalizePressSlots(p);
        let pressTotalTyres = 0;
        let pressTotalWeight = 0;
        let maxPlanHours = 0;

        const slots: LivePlanSlotView[] = rawSlots.map((s) => {
          const live = resolveSlot(s.livePid2);
          const changing = resolveSlot(s.changingPid2);
          const noOfTyres = s.noOfTyres;
          const curingTimeHours = live.curingTimeHours;
          const greenTyreWeight = live.greenTyreWeight;
          const slotPlanTyres = live.pid2 ? noOfTyres : 0;
          const slotPlanWeight = live.pid2
            ? round2(slotPlanTyres * greenTyreWeight)
            : 0;
          const slotPlanHours = live.pid2
            ? round2(slotPlanTyres * curingTimeHours)
            : 0;

          pressTotalTyres += slotPlanTyres;
          pressTotalWeight = round2(pressTotalWeight + slotPlanWeight);
          if (slotPlanHours > maxPlanHours) {
            maxPlanHours = slotPlanHours;
          }

          return {
            slotId: s.slotId,
            live,
            changing,
            curingTimeHours,
            greenTyreWeight,
            noOfTyres,
            slotPlanTyres,
            slotPlanWeight,
            slotPlanHours,
          };
        });

        lineTotalTyres += pressTotalTyres;
        lineTotalWeight = round2(lineTotalWeight + pressTotalWeight);

        return {
          pressId: p.pressId,
          pressName: p.pressName,
          startTime: p.startTime || "",
          estEndTime: computeEstEndTime(p.startTime || "", maxPlanHours),
          totalPlanTyres: pressTotalTyres,
          totalPlanWeight: pressTotalWeight,
          maxPlanHours,
          slots,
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
      totalSlots: lines.reduce(
        (s, l) => s + l.presses.reduce((ps, p) => ps + p.slots.length, 0),
        0
      ),
      runningAssigned: lines.reduce(
        (s, l) =>
          s +
          l.presses.reduce(
            (ps, p) => ps + p.slots.filter((sl) => Boolean(sl.live.pid2)).length,
            0
          ),
        0
      ),
      changingAssigned: lines.reduce(
        (s, l) =>
          s +
          l.presses.reduce(
            (ps, p) =>
              ps + p.slots.filter((sl) => Boolean(sl.changing.pid2)).length,
            0
          ),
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
      const lineId = String(body?.lineId || "").trim() || makeId("line");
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
      const pressId = String(body?.pressId || "").trim() || makeId("press");
      await col.updateOne(
        { lineId },
        {
          $push: {
            presses: {
              pressId,
              pressName,
              startTime: "",
              default4Applied: true,
              slots: buildDefaultSlots(pressId, 4),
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
      const existingPress = lineDoc?.presses.find((p) => p.pressId === pressId);
      if (!existingPress) {
        return NextResponse.json({ error: "Press not found." }, { status: 404 });
      }

      const updated: StoredPressDoc = {
        ...existingPress,
        slots: normalizePressSlots(existingPress),
      };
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
      return NextResponse.json({ ok: true });
    }

    if (action === "add_slot") {
      const lineId = String(body?.lineId || "").trim();
      const pressId = String(body?.pressId || "").trim();
      const lineDoc = await col.findOne({ lineId });
      const existingPress = lineDoc?.presses.find((p) => p.pressId === pressId);
      if (!existingPress) {
        return NextResponse.json({ error: "Press not found." }, { status: 404 });
      }
      const slots = normalizePressSlots(existingPress);
      const slotId = String(body?.slotId || "").trim() || makeId("slot");
      slots.push({
        slotId,
        livePid2: "",
        changingPid2: "",
        noOfTyres: 5,
      });

      await col.updateOne(
        { lineId, "presses.pressId": pressId },
        {
          $set: {
            "presses.$.default4Applied": true,
            "presses.$.slots": slots,
            updatedBy: session.user.username,
            updatedAt: now,
          },
        }
      );
      return NextResponse.json({ ok: true, slotId });
    }

    if (action === "remove_slot") {
      const lineId = String(body?.lineId || "").trim();
      const pressId = String(body?.pressId || "").trim();
      const slotId = String(body?.slotId || "").trim();
      const lineDoc = await col.findOne({ lineId });
      const existingPress = lineDoc?.presses.find((p) => p.pressId === pressId);
      if (!existingPress) {
        return NextResponse.json({ error: "Press not found." }, { status: 404 });
      }
      const slots = normalizePressSlots(existingPress).filter(
        (s) => s.slotId !== slotId
      );
      if (slots.length === 0) {
        slots.push({
          slotId: makeId("slot"),
          livePid2: "",
          changingPid2: "",
          noOfTyres: 5,
        });
      }
      await col.updateOne(
        { lineId, "presses.pressId": pressId },
        {
          $set: {
            "presses.$.slots": slots,
            updatedBy: session.user.username,
            updatedAt: now,
          },
        }
      );
      return NextResponse.json({ ok: true });
    }

    if (action === "update_slot") {
      const lineId = String(body?.lineId || "").trim();
      const pressId = String(body?.pressId || "").trim();
      const slotId = String(body?.slotId || "").trim();
      const lineDoc = await col.findOne({ lineId });
      const existingPress = lineDoc?.presses.find((p) => p.pressId === pressId);
      if (!existingPress) {
        return NextResponse.json({ error: "Press not found." }, { status: 404 });
      }
      const slots = normalizePressSlots(existingPress);
      const slotIdx = slots.findIndex((s) => s.slotId === slotId);
      if (slotIdx === -1) {
        return NextResponse.json({ error: "Mould slot not found." }, { status: 404 });
      }

      const nextSlot = { ...slots[slotIdx] };
      if (body?.livePid2 !== undefined) {
        nextSlot.livePid2 = String(body.livePid2).trim();
      }
      if (body?.changingPid2 !== undefined) {
        nextSlot.changingPid2 = String(body.changingPid2).trim();
      }
      if (body?.noOfTyres !== undefined) {
        const n = Number(body.noOfTyres);
        if (!Number.isFinite(n) || n < 0) {
          return NextResponse.json(
            { error: "No of Tyre must be 0 or greater." },
            { status: 400 }
          );
        }
        nextSlot.noOfTyres = n;
      }
      slots[slotIdx] = nextSlot;

      await col.updateOne(
        { lineId, "presses.pressId": pressId },
        {
          $set: {
            "presses.$.slots": slots,
            updatedBy: session.user.username,
            updatedAt: now,
          },
        }
      );
      return NextResponse.json({ ok: true, slot: nextSlot });
    }

    if (action === "swap_slot_to_live") {
      const lineId = String(body?.lineId || "").trim();
      const pressId = String(body?.pressId || "").trim();
      const slotId = String(body?.slotId || "").trim();
      const lineDoc = await col.findOne({ lineId });
      const existingPress = lineDoc?.presses.find((p) => p.pressId === pressId);
      if (!existingPress) {
        return NextResponse.json({ error: "Press not found." }, { status: 404 });
      }
      const slots = normalizePressSlots(existingPress);
      const slotIdx = slots.findIndex((s) => s.slotId === slotId);
      if (slotIdx === -1) {
        return NextResponse.json({ error: "Mould slot not found." }, { status: 404 });
      }
      if (!slots[slotIdx].changingPid2) {
        return NextResponse.json(
          { error: "MOULD CHANGING PID2 is empty." },
          { status: 400 }
        );
      }
      slots[slotIdx] = {
        ...slots[slotIdx],
        livePid2: slots[slotIdx].changingPid2,
        changingPid2: "",
      };

      await col.updateOne(
        { lineId, "presses.pressId": pressId },
        {
          $set: {
            "presses.$.slots": slots,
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
