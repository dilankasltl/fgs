import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/mongodb";
import {
  createSessionToken,
  ensureDefaultUsers,
  getCookieOptions,
  getPermissionsForUser,
  SESSION_COOKIE_NAME,
  toSafeUser,
  UserDoc,
  verifyPassword,
} from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const username = String(body?.username || "")
      .trim()
      .toLowerCase();
    const password = String(body?.password || "");

    if (!username || !password) {
      return NextResponse.json(
        { error: "Username and password are required." },
        { status: 400 }
      );
    }

    const db = await getDb();
    await ensureDefaultUsers(db);

    const userDoc = await db
      .collection<UserDoc>("users")
      .findOne({ username });

    if (!userDoc || !verifyPassword(password, userDoc.passwordHash)) {
      return NextResponse.json(
        { error: "Invalid username or password." },
        { status: 401 }
      );
    }

    if (userDoc.active === false) {
      return NextResponse.json(
        { error: "Your account is disabled. Contact Admin." },
        { status: 403 }
      );
    }

    const safeUser = toSafeUser(userDoc);
    const permissions = getPermissionsForUser(safeUser);
    const token = createSessionToken(safeUser.username);

    const res = NextResponse.json({
      ok: true,
      user: safeUser,
      permissions,
    });
    res.cookies.set(SESSION_COOKIE_NAME, token, getCookieOptions(req));
    return res;
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Login failed." },
      { status: 500 }
    );
  }
}
