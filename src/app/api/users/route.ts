import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/mongodb";
import {
  ALL_FGS_TABS,
  ensureDefaultUsers,
  FgsTabKey,
  getDefaultDepartment,
  getSessionUser,
  hashPassword,
  toSafeUser,
  UserDoc,
  UserRole,
} from "@/lib/auth";

export const dynamic = "force-dynamic";

const VALID_ROLES: UserRole[] = ["admin", "fgs", "planning", "both"];
const VALID_FGS_TAB_SET = new Set<string>(ALL_FGS_TABS);

function sanitizeAllowedTabs(raw: unknown): FgsTabKey[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const cleaned = raw
    .map((x) => String(x || "").trim())
    .filter((x): x is FgsTabKey => VALID_FGS_TAB_SET.has(x));
  const unique = Array.from(new Set(cleaned));
  return unique.length > 0 ? unique : undefined;
}

function isValidRole(role: unknown): role is UserRole {
  return typeof role === "string" && VALID_ROLES.includes(role as UserRole);
}

export async function GET() {
  try {
    const session = await getSessionUser();
    if (!session || !session.permissions.canManageUsers) {
      return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    }

    const db = await getDb();
    await ensureDefaultUsers(db);

    const docs = await db
      .collection<UserDoc>("users")
      .find({})
      .sort({ createdAt: 1 })
      .toArray();

    return NextResponse.json({
      users: docs.map(toSafeUser),
    });
  } catch (err) {
    console.error("Users GET error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load users." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getSessionUser();
    if (!session || !session.permissions.canManageUsers) {
      return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const username = String(body?.username || "")
      .trim()
      .toLowerCase();
    const fullName = String(body?.fullName || "").trim();
    const password = String(body?.password || "");
    const role = body?.role;
    const department = String(body?.department || "").trim();
    const readOnly = Boolean(body?.readOnly);
    const allowedTabs = sanitizeAllowedTabs(body?.allowedTabs);
    const canDeleteCompletePdi = Boolean(body?.canDeleteCompletePdi);

    if (!username || !/^[a-z0-9._-]{2,32}$/.test(username)) {
      return NextResponse.json(
        {
          error:
            "Username must be 2-32 characters (letters, numbers, dot, underscore, hyphen).",
        },
        { status: 400 }
      );
    }
    if (!fullName) {
      return NextResponse.json(
        { error: "Full name is required." },
        { status: 400 }
      );
    }
    if (password.length < 4) {
      return NextResponse.json(
        { error: "Password must be at least 4 characters." },
        { status: 400 }
      );
    }
    if (!isValidRole(role)) {
      return NextResponse.json({ error: "Invalid role." }, { status: 400 });
    }

    const db = await getDb();
    await ensureDefaultUsers(db);
    const usersCol = db.collection<UserDoc>("users");

    const existing = await usersCol.findOne({ username });
    if (existing) {
      return NextResponse.json(
        { error: `Username "${username}" already exists.` },
        { status: 409 }
      );
    }

    const now = new Date().toISOString();
    const doc: UserDoc = {
      username,
      fullName,
      role,
      department: department || getDefaultDepartment(role),
      readOnly,
      active: true,
      ...(allowedTabs ? { allowedTabs } : {}),
      ...(canDeleteCompletePdi ? { canDeleteCompletePdi: true } : {}),
      passwordHash: hashPassword(password),
      createdAt: now,
      updatedAt: now,
    };

    await usersCol.insertOne(doc);

    return NextResponse.json({ ok: true, user: toSafeUser(doc) });
  } catch (err) {
    console.error("Users POST error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create user." },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  try {
    const session = await getSessionUser();
    if (!session || !session.permissions.canManageUsers) {
      return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const username = String(body?.username || "")
      .trim()
      .toLowerCase();

    if (!username) {
      return NextResponse.json(
        { error: "Username is required." },
        { status: 400 }
      );
    }

    const db = await getDb();
    const usersCol = db.collection<UserDoc>("users");
    const target = await usersCol.findOne({ username });

    if (!target) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    const updates: Partial<UserDoc> = {
      updatedAt: new Date().toISOString(),
    };
    const unsetFields: Record<string, "" | 1> = {};

    if (typeof body?.fullName === "string" && body.fullName.trim()) {
      updates.fullName = body.fullName.trim();
    }
    if (isValidRole(body?.role)) {
      if (username === session.user.username && body.role !== "admin") {
        return NextResponse.json(
          { error: "You cannot downgrade your own Admin role." },
          { status: 400 }
        );
      }
      updates.role = body.role;
      if (typeof body?.department !== "string" || !body.department.trim()) {
        updates.department = getDefaultDepartment(body.role);
      }
    }
    if (typeof body?.department === "string" && body.department.trim()) {
      updates.department = body.department.trim();
    }
    if (typeof body?.readOnly === "boolean") {
      updates.readOnly = body.readOnly;
    }
    if (body?.allowedTabs !== undefined) {
      const cleanedTabs = sanitizeAllowedTabs(body.allowedTabs);
      if (cleanedTabs && cleanedTabs.length < ALL_FGS_TABS.length) {
        updates.allowedTabs = cleanedTabs;
      } else {
        unsetFields.allowedTabs = "";
      }
    }
    if (typeof body?.canDeleteCompletePdi === "boolean") {
      updates.canDeleteCompletePdi = body.canDeleteCompletePdi;
    }
    if (typeof body?.active === "boolean") {
      if (username === session.user.username && !body.active) {
        return NextResponse.json(
          { error: "You cannot disable your own account." },
          { status: 400 }
        );
      }
      updates.active = body.active;
    }
    if (typeof body?.password === "string" && body.password.trim()) {
      if (body.password.trim().length < 4) {
        return NextResponse.json(
          { error: "New password must be at least 4 characters." },
          { status: 400 }
        );
      }
      updates.passwordHash = hashPassword(body.password.trim());
    }

    const updateQuery: Record<string, unknown> = { $set: updates };
    if (Object.keys(unsetFields).length > 0) {
      updateQuery.$unset = unsetFields;
    }
    await usersCol.updateOne({ username }, updateQuery);
    const updated = await usersCol.findOne({ username });

    return NextResponse.json({
      ok: true,
      user: updated ? toSafeUser(updated) : null,
    });
  } catch (err) {
    console.error("Users PUT error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update user." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const session = await getSessionUser();
    if (!session || !session.permissions.canManageUsers) {
      return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const username = (searchParams.get("username") || "").trim().toLowerCase();

    if (!username) {
      return NextResponse.json(
        { error: "Username is required." },
        { status: 400 }
      );
    }

    if (username === session.user.username) {
      return NextResponse.json(
        { error: "You cannot delete your own logged-in account." },
        { status: 400 }
      );
    }

    const db = await getDb();
    const res = await db.collection<UserDoc>("users").deleteOne({ username });
    if (res.deletedCount === 0) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    return NextResponse.json({ ok: true, deleted: username });
  } catch (err) {
    console.error("Users DELETE error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete user." },
      { status: 500 }
    );
  }
}
