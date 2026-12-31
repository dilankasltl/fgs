import crypto from "crypto";
import { cookies } from "next/headers";
import { Db } from "mongodb";
import { getDb } from "./mongodb";

export type UserRole = "admin" | "fgs" | "planning" | "both";

export type FgsTabKey =
  | "balance"
  | "orders"
  | "fgs"
  | "location"
  | "timeline"
  | "out"
  | "gt_merge"
  | "ready_pdi"
  | "reband";

export const ALL_FGS_TABS: FgsTabKey[] = [
  "balance",
  "orders",
  "fgs",
  "location",
  "timeline",
  "out",
  "gt_merge",
  "ready_pdi",
  "reband",
];

export const PERERA_FGS_TABS: FgsTabKey[] = [
  "balance",
  "orders",
  "fgs",
  "location",
];

export const AKILA_FGS_TABS: FgsTabKey[] = [
  "balance",
  "orders",
  "gt_merge",
  "ready_pdi",
];

export interface UserDoc {
  username: string;
  fullName: string;
  role: UserRole;
  department: string;
  readOnly: boolean;
  active: boolean;
  allowedTabs?: FgsTabKey[];
  canDeleteCompletePdi?: boolean;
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
  allowedTabs?: FgsTabKey[];
  canDeleteCompletePdi?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface UserPermissions {
  canViewBalance: boolean;
  canViewFgs: boolean;
  canViewOrders: boolean;
  canViewFgsTab: boolean;
  canViewLocation: boolean;
  canViewTimeline: boolean;
  canViewOut: boolean;
  canViewGtMerge: boolean;
  canViewReadyPdi: boolean;
  canViewReband: boolean;
  canEditFgs: boolean;
  canDeleteCompletePdi: boolean;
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
    ...(Array.isArray(user.allowedTabs) && user.allowedTabs.length > 0
      ? { allowedTabs: user.allowedTabs }
      : {}),
    ...(user.canDeleteCompletePdi !== undefined
      ? { canDeleteCompletePdi: Boolean(user.canDeleteCompletePdi) }
      : {}),
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

export function getPermissionsForUser(user: SafeUser): UserPermissions {
  const lowerUsername = user.username.toLowerCase();
  if (user.role === "admin") {
    return {
      canViewBalance: true,
      canViewFgs: true,
      canViewOrders: true,
      canViewFgsTab: true,
      canViewLocation: true,
      canViewTimeline: true,
      canViewOut: true,
      canViewGtMerge: true,
      canViewReadyPdi: true,
      canViewReband: true,
      canEditFgs: true,
      canDeleteCompletePdi: true,
      canViewPlanning: true,
      canEditPlanning: true,
      canSync: true,
      canChangeDropboxUrl: true,
      canManageUsers: true,
    };
  }
  if (user.role === "planning") {
    return {
      canViewBalance: true,
      canViewFgs: false,
      canViewOrders: false,
      canViewFgsTab: false,
      canViewLocation: false,
      canViewTimeline: false,
      canViewOut: false,
      canViewGtMerge: false,
      canViewReadyPdi: false,
      canViewReband: false,
      canEditFgs: false,
      canDeleteCompletePdi: false,
      canViewPlanning: true,
      canEditPlanning: !user.readOnly,
      canSync: !user.readOnly,
      canChangeDropboxUrl: !user.readOnly,
      canManageUsers: false,
    };
  }

  const customTabs =
    Array.isArray(user.allowedTabs) && user.allowedTabs.length > 0
      ? new Set(user.allowedTabs)
      : null;
  const hasTab = (tab: FgsTabKey) => (customTabs ? customTabs.has(tab) : true);

  const canViewBalance = hasTab("balance");
  const canViewOrders = hasTab("orders");
  const canViewFgsTab = hasTab("fgs");
  const canViewLocation = hasTab("location");
  const canViewTimeline = hasTab("timeline");
  const canViewOut = hasTab("out");
  const canViewGtMerge = hasTab("gt_merge");
  const canViewReadyPdi = hasTab("ready_pdi");
  // REBAND access is restricted to Dimuthu, Dhammika, and Admin (unless explicitly granted in allowedTabs)
  const canViewReband = customTabs
    ? customTabs.has("reband")
    : lowerUsername === "dimuthu" || lowerUsername === "dhammika";
  const canViewFgs =
    canViewOrders ||
    canViewFgsTab ||
    canViewLocation ||
    canViewTimeline ||
    canViewOut ||
    canViewGtMerge ||
    canViewReadyPdi ||
    canViewReband;

  const canDeleteCompletePdi =
    lowerUsername === "dhammika" || Boolean(user.canDeleteCompletePdi);

  if (user.role === "fgs") {
    return {
      canViewBalance,
      canViewFgs,
      canViewOrders,
      canViewFgsTab,
      canViewLocation,
      canViewTimeline,
      canViewOut,
      canViewGtMerge,
      canViewReadyPdi,
      canViewReband,
      canEditFgs: !user.readOnly,
      canDeleteCompletePdi,
      canViewPlanning: false,
      canEditPlanning: false,
      canSync: !user.readOnly,
      canChangeDropboxUrl: false,
      canManageUsers: false,
    };
  }
  // role === "both" (e.g. Dhammika: views both FGS & Planning)
  return {
    canViewBalance,
    canViewFgs,
    canViewOrders,
    canViewFgsTab,
    canViewLocation,
    canViewTimeline,
    canViewOut,
    canViewGtMerge,
    canViewReadyPdi,
    canViewReband,
    canEditFgs: !user.readOnly,
    canDeleteCompletePdi,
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

let fgsSplitSeedChecked = false;

export async function ensureDefaultUsers(db: Db): Promise<void> {
  const usersCol = db.collection<UserDoc>("users");
  const count = await usersCol.countDocuments({});
  const now = new Date().toISOString();

  if (count === 0) {
    const defaults: UserDoc[] = [
      {
        username: "admin",
        fullName: "Admin",
        role: "admin",
        department: "Administration",
        readOnly: false,
        active: true,
        canDeleteCompletePdi: true,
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
        canDeleteCompletePdi: true,
        passwordHash: hashPassword("dhammika123"),
        createdAt: now,
        updatedAt: now,
      },
      {
        username: "perera",
        fullName: "Perera",
        role: "fgs",
        department: "FGS",
        readOnly: false,
        active: true,
        allowedTabs: PERERA_FGS_TABS,
        passwordHash: hashPassword("perera123"),
        createdAt: now,
        updatedAt: now,
      },
      {
        username: "akila",
        fullName: "Akila",
        role: "fgs",
        department: "FGS - GT & PDI",
        readOnly: false,
        active: true,
        allowedTabs: AKILA_FGS_TABS,
        passwordHash: hashPassword("akila123"),
        createdAt: now,
        updatedAt: now,
      },
    ];

    await usersCol.insertMany(defaults, { ordered: false });
    await db
      .collection("app_flags")
      .updateOne(
        { _id: "seed_fgs_split_users_v1" as unknown as never },
        { $set: { seededAt: now } },
        { upsert: true }
      )
      .catch(() => {});
    fgsSplitSeedChecked = true;
    return;
  }

  if (fgsSplitSeedChecked) return;

  const flagsCol = db.collection("app_flags");
  const flag = await flagsCol.findOne({
    _id: "seed_fgs_split_users_v1" as unknown as never,
  });
  if (!flag) {
    const splitUsers: UserDoc[] = [
      {
        username: "perera",
        fullName: "Perera",
        role: "fgs",
        department: "FGS",
        readOnly: false,
        active: true,
        allowedTabs: PERERA_FGS_TABS,
        passwordHash: hashPassword("perera123"),
        createdAt: now,
        updatedAt: now,
      },
      {
        username: "akila",
        fullName: "Akila",
        role: "fgs",
        department: "FGS - GT & PDI",
        readOnly: false,
        active: true,
        allowedTabs: AKILA_FGS_TABS,
        passwordHash: hashPassword("akila123"),
        createdAt: now,
        updatedAt: now,
      },
    ];

    for (const u of splitUsers) {
      const exists = await usersCol.findOne({ username: u.username });
      if (!exists) {
        await usersCol.insertOne(u);
      }
    }
    await usersCol.updateOne(
      { username: "dhammika" },
      { $set: { canDeleteCompletePdi: true } }
    );
    await flagsCol.updateOne(
      { _id: "seed_fgs_split_users_v1" as unknown as never },
      { $set: { seededAt: now } },
      { upsert: true }
    );
  }
  fgsSplitSeedChecked = true;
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
