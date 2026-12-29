import crypto from "crypto";
import { cookies } from "next/headers";
import { Db } from "mongodb";
import { getDb } from "./mongodb";

export type UserRole = "admin" | "fgs" | "planning" | "both";

export interface UserDoc {
  username: string;
  fullName: string;
  role: UserRole;
  department: string;
  readOnly: boolean;
  active: boolean;
  passwordHash: string;
  createdAt: string;
  updatedAt: string;
}

export interface SafeUser {
  username: string;
  fullName: string;
  role: UserRole;
  department: string;
  readOnly: boolean;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface UserPermissions {
  canViewBalance: boolean;
  canViewFgs: boolean;
  canEditFgs: boolean;
  canViewPlanning: boolean;
  canEditPlanning: boolean;
  canSync: boolean;
  canChangeDropboxUrl: boolean;
  canManageUsers: boolean;
}

export const SESSION_COOKIE_NAME = "suntws_session";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days

function getAuthSecret(): string {
  if (process.env.AUTH_SECRET) return process.env.AUTH_SECRET;
  const fallbackSeed =
    process.env.MONGODB_URI || "sun-tws-fgs-default-secret";
  return crypto.createHash("sha256").update(fallbackSeed).digest("hex");
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const keyBuf = Buffer.from(keyHex, "hex");
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

export function toSafeUser(user: UserDoc): SafeUser {
  return {
    username: user.username,
    fullName: user.fullName,
    role: user.role,
    department: user.department,
    readOnly: Boolean(user.readOnly),
    active: user.active !== false,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

export function getPermissionsForUser(user: SafeUser): UserPermissions {
  if (user.role === "admin") {
    return {
      canViewBalance: true,
      canViewFgs: true,
      canEditFgs: true,
      canViewPlanning: true,
      canEditPlanning: true,
      canSync: true,
      canChangeDropboxUrl: true,
      canManageUsers: true,
    };
  }
  if (user.role === "fgs") {
    return {
      canViewBalance: true,
      canViewFgs: true,
      canEditFgs: !user.readOnly,
      canViewPlanning: false,
      canEditPlanning: false,
      canSync: !user.readOnly,
      canChangeDropboxUrl: false,
      canManageUsers: false,
    };
  }
  if (user.role === "planning") {
    return {
      canViewBalance: true,
      canViewFgs: false,
      canEditFgs: false,
      canViewPlanning: true,
      canEditPlanning: !user.readOnly,
      canSync: !user.readOnly,
      canChangeDropboxUrl: !user.readOnly,
      canManageUsers: false,
    };
  }
  // role === "both" (e.g. Dhammika: views both FGS & Planning)
  return {
    canViewBalance: true,
    canViewFgs: true,
    canEditFgs: !user.readOnly,
    canViewPlanning: true,
    canEditPlanning: !user.readOnly,
    canSync: !user.readOnly,
    canChangeDropboxUrl: false,
    canManageUsers: false,
  };
}

export function getDefaultDepartment(role: UserRole): string {
  switch (role) {
    case "admin":
      return "Administration";
    case "fgs":
      return "FGS";
    case "planning":
      return "Planning";
    case "both":
      return "FGS & Planning";
  }
}

export async function ensureDefaultUsers(db: Db): Promise<void> {
  const usersCol = db.collection<UserDoc>("users");
  const count = await usersCol.countDocuments({});
  if (count > 0) return;

  const now = new Date().toISOString();
  const defaults: UserDoc[] = [
    {
      username: "admin",
      fullName: "Admin",
      role: "admin",
      department: "Administration",
      readOnly: false,
      active: true,
      passwordHash: hashPassword("admin123"),
      createdAt: now,
      updatedAt: now,
    },
    {
      username: "dimuthu",
      fullName: "Dimuthu",
      role: "fgs",
      department: "FGS",
      readOnly: false,
      active: true,
      passwordHash: hashPassword("dimuthu123"),
      createdAt: now,
      updatedAt: now,
    },
    {
      username: "avishka",
      fullName: "Avishka",
      role: "planning",
      department: "Planning",
      readOnly: false,
      active: true,
      passwordHash: hashPassword("avishka123"),
      createdAt: now,
      updatedAt: now,
    },
    {
      username: "dhammika",
      fullName: "Dhammika",
      role: "both",
      department: "FGS & Planning",
      readOnly: true,
      active: true,
      passwordHash: hashPassword("dhammika123"),
      createdAt: now,
      updatedAt: now,
    },
  ];

  await usersCol.insertMany(defaults, { ordered: false });
}

export function createSessionToken(username: string): string {
  const payload = {
    username,
    exp: Date.now() + SESSION_MAX_AGE_SECONDS * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const sig = crypto
    .createHmac("sha256", getAuthSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifySessionToken(
  token: string | undefined
): { username: string } | null {
  if (!token || !token.includes(".")) return null;
  const [encoded, sig] = token.split(".");
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac("sha256", getAuthSecret())
    .update(encoded)
    .digest("base64url");

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (
    sigBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(sigBuf, expectedBuf)
  ) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as { username?: string; exp?: number };
    if (!parsed.username || !parsed.exp || Date.now() > parsed.exp) {
      return null;
    }
    return { username: parsed.username };
  } catch {
    return null;
  }
}

export async function getSessionUser(): Promise<{
  user: SafeUser;
  permissions: UserPermissions;
} | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    const verified = verifySessionToken(token);
    if (!verified) return null;

    const db = await getDb();
    await ensureDefaultUsers(db);

    const userDoc = await db
      .collection<UserDoc>("users")
      .findOne({ username: verified.username.toLowerCase() });

    if (!userDoc || userDoc.active === false) {
      return null;
    }

    const safe = toSafeUser(userDoc);
    return {
      user: safe,
      permissions: getPermissionsForUser(safe),
    };
  } catch {
    return null;
  }
}

export function getCookieOptions(req?: Request) {
  const proto = req?.headers.get("x-forwarded-proto") || "";
  const isHttps =
    proto.includes("https") || (req?.url?.startsWith("https://") ?? false);
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: isHttps,
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  };
}
