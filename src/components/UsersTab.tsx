"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Users,
  UserPlus,
  Edit3,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Shield,
  Eye,
  Save,
  X,
} from "lucide-react";
import type { ClientUser, FgsTabKey } from "./LoginScreen";

const FGS_TAB_OPTIONS: Array<{ key: FgsTabKey; label: string }> = [
  { key: "balance", label: "Order Balance" },
  { key: "orders", label: "Order Names" },
  { key: "fgs", label: "FGS" },
  { key: "location", label: "LOCATION" },
  { key: "timeline", label: "TIME LINE" },
  { key: "out", label: "REPAIR" },
  { key: "gt_merge", label: "STOCK MERGE WITH GT" },
  { key: "ready_pdi", label: "READY TO PDI" },
  { key: "reband", label: "REBAND" },
];

const ALL_FGS_TAB_KEYS: FgsTabKey[] = FGS_TAB_OPTIONS.map((t) => t.key);
const DEFAULT_FGS_TAB_KEYS: FgsTabKey[] = FGS_TAB_OPTIONS.filter(
  (t) => t.key !== "reband"
).map((t) => t.key);
const PERERA_PRESET: FgsTabKey[] = ["balance", "orders", "fgs", "location"];
const AKILA_PRESET: FgsTabKey[] = ["balance", "orders", "gt_merge", "ready_pdi"];

interface UserRecord extends ClientUser {
  createdAt: string;
  updatedAt: string;
}

interface UsersTabProps {
  currentUsername: string;
}

const ROLE_LABELS: Record<ClientUser["role"], string> = {
  admin: "Admin (Full Access)",
  fgs: "FGS Department",
  planning: "Planning Department",
  both: "FGS & Planning",
};

const ROLE_BADGE: Record<ClientUser["role"], string> = {
  admin:
    "bg-violet-100 dark:bg-violet-950/70 text-violet-800 dark:text-violet-300 border-violet-200 dark:border-violet-800/60",
  fgs: "bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60",
  planning:
    "bg-sky-100 dark:bg-sky-950/70 text-sky-800 dark:text-sky-300 border-sky-200 dark:border-sky-800/60",
  both: "bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/60",
};

export default function UsersTab({ currentUsername }: UsersTabProps) {
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Add user form state
  const [newUsername, setNewUsername] = useState("");
  const [newFullName, setNewFullName] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState<ClientUser["role"]>("fgs");
  const [newDepartment, setNewDepartment] = useState("FGS");
  const [newReadOnly, setNewReadOnly] = useState(false);
  const [newAllowedTabs, setNewAllowedTabs] =
    useState<FgsTabKey[]>(DEFAULT_FGS_TAB_KEYS);
  const [newCanDeleteCompletePdi, setNewCanDeleteCompletePdi] = useState(false);
  const [creating, setCreating] = useState(false);

  // Edit user state
  const [editingUsername, setEditingUsername] = useState<string | null>(null);
  const [editFullName, setEditFullName] = useState("");
  const [editRole, setEditRole] = useState<ClientUser["role"]>("fgs");
  const [editDepartment, setEditDepartment] = useState("");
  const [editReadOnly, setEditReadOnly] = useState(false);
  const [editAllowedTabs, setEditAllowedTabs] =
    useState<FgsTabKey[]>(ALL_FGS_TAB_KEYS);
  const [editCanDeleteCompletePdi, setEditCanDeleteCompletePdi] =
    useState(false);
  const [editActive, setEditActive] = useState(true);
  const [editPassword, setEditPassword] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/users", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load users");
      setUsers(data.users || []);
    } catch (err) {
      setStatusMsg({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to load users.",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  function handleNewRoleChange(r: ClientUser["role"]) {
    setNewRole(r);
    if (r === "admin") {
      setNewDepartment("Administration");
      setNewReadOnly(false);
      setNewCanDeleteCompletePdi(true);
    } else if (r === "fgs") {
      setNewDepartment("FGS");
      setNewReadOnly(false);
      setNewCanDeleteCompletePdi(false);
    } else if (r === "planning") {
      setNewDepartment("Planning");
      setNewReadOnly(false);
      setNewCanDeleteCompletePdi(false);
    } else {
      setNewDepartment("FGS & Planning");
      setNewReadOnly(true);
      setNewCanDeleteCompletePdi(false);
    }
  }

  function toggleTab(list: FgsTabKey[], key: FgsTabKey): FgsTabKey[] {
    if (list.includes(key)) {
      const next = list.filter((k) => k !== key);
      return next.length > 0 ? next : list;
    }
    return [...list, key];
  }

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: newUsername.trim(),
          fullName: newFullName.trim(),
          password: newPassword,
          role: newRole,
          department: newDepartment.trim(),
          readOnly: newReadOnly,
          ...(newRole === "fgs" || newRole === "both"
            ? {
                allowedTabs:
                  newAllowedTabs.length < ALL_FGS_TAB_KEYS.length
                    ? newAllowedTabs
                    : undefined,
                canDeleteCompletePdi: newCanDeleteCompletePdi,
              }
            : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create user");

      setStatusMsg({
        type: "success",
        text: `User "${data.user.fullName}" (${data.user.username}) created.`,
      });
      setNewUsername("");
      setNewFullName("");
      setNewPassword("");
      await loadUsers();
    } catch (err) {
      setStatusMsg({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to create user.",
      });
    } finally {
      setCreating(false);
    }
  }

  function startEdit(u: UserRecord) {
    setEditingUsername(u.username);
    setEditFullName(u.fullName);
    setEditRole(u.role);
    setEditDepartment(u.department);
    setEditReadOnly(u.readOnly);
    setEditAllowedTabs(
      u.allowedTabs && u.allowedTabs.length > 0
        ? u.allowedTabs
        : u.role === "admin" ||
          u.username.toLowerCase() === "dimuthu" ||
          u.username.toLowerCase() === "dhammika"
        ? ALL_FGS_TAB_KEYS
        : DEFAULT_FGS_TAB_KEYS
    );
    setEditCanDeleteCompletePdi(
      u.role === "admin" ||
        u.username.toLowerCase() === "dhammika" ||
        Boolean(u.canDeleteCompletePdi)
    );
    setEditActive(u.active);
    setEditPassword("");
  }

  async function handleSaveEdit(username: string) {
    setSavingEdit(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/users", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username,
          fullName: editFullName.trim(),
          role: editRole,
          department: editDepartment.trim(),
          readOnly: editReadOnly,
          active: editActive,
          ...(editRole === "fgs" || editRole === "both"
            ? {
                allowedTabs: editAllowedTabs,
                canDeleteCompletePdi: editCanDeleteCompletePdi,
              }
            : {}),
          password: editPassword.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update user");

      setEditingUsername(null);
      setStatusMsg({
        type: "success",
        text: `Updated user "${username}".`,
      });
      await loadUsers();
    } catch (err) {
      setStatusMsg({
        type: "error",
        text: err instanceof Error ? err.message : "Update failed.",
      });
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDelete(username: string) {
    if (!confirm(`Delete user "${username}"?`)) return;
    setStatusMsg(null);
    try {
      const res = await fetch(
        `/api/users?username=${encodeURIComponent(username)}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to delete user");
      setStatusMsg({
        type: "success",
        text: `Deleted user "${username}".`,
      });
      await loadUsers();
    } catch (err) {
      setStatusMsg({
        type: "error",
        text: err instanceof Error ? err.message : "Delete failed.",
      });
    }
  }

  return (
    <section className="space-y-5">
      {statusMsg && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs ${
            statusMsg.type === "success"
              ? "border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200"
              : "border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-200"
          }`}
        >
          {statusMsg.type === "success" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{statusMsg.text}</span>
        </div>
      )}

      {/* Add User Form */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm">
        <div className="flex items-center gap-2.5 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-indigo-600 text-white">
            <UserPlus className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Add New User
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Create logins for FGS, Planning, FGS &amp; Planning Viewer, or Admin
            </p>
          </div>
        </div>

        <form
          onSubmit={handleCreateUser}
          className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6 items-end"
        >
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
              Username
            </label>
            <input
              type="text"
              required
              value={newUsername}
              onChange={(e) => setNewUsername(e.target.value)}
              placeholder="e.g. kamal"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
              Full Name
            </label>
            <input
              type="text"
              required
              value={newFullName}
              onChange={(e) => setNewFullName(e.target.value)}
              placeholder="e.g. Kamal Perera"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
              Password
            </label>
            <input
              type="password"
              required
              minLength={4}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Min 4 characters"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
              Role / Access
            </label>
            <select
              value={newRole}
              onChange={(e) =>
                handleNewRoleChange(e.target.value as ClientUser["role"])
              }
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
            >
              <option value="fgs">FGS Department</option>
              <option value="planning">Planning Department</option>
              <option value="both">FGS &amp; Planning</option>
              <option value="admin">Admin</option>
            </select>
          </div>

          <div className="flex items-center gap-2 h-9">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={newReadOnly}
                disabled={newRole === "admin"}
                onChange={(e) => setNewReadOnly(e.target.checked)}
                className="h-4 w-4 accent-indigo-600"
              />
              View Only (No Scan/Edit)
            </label>
          </div>

          <button
            type="submit"
            disabled={creating}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:from-indigo-500 hover:to-blue-500 disabled:opacity-50 cursor-pointer"
          >
            <UserPlus className="h-3.5 w-3.5" />
            {creating ? "Adding..." : "Add User"}
          </button>

          {(newRole === "fgs" || newRole === "both") && (
            <div className="sm:col-span-2 lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                  Allowed FGS Tabs:
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setNewAllowedTabs(ALL_FGS_TAB_KEYS)}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-0.5 text-[10px] font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 cursor-pointer"
                  >
                    All FGS Tabs
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewAllowedTabs(PERERA_PRESET)}
                    className="rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 cursor-pointer"
                  >
                    Perera Preset (Balance, Orders, FGS, Location)
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewAllowedTabs(AKILA_PRESET)}
                    className="rounded-lg border border-cyan-200 dark:border-cyan-800 bg-cyan-50 dark:bg-cyan-950/50 px-2 py-0.5 text-[10px] font-semibold text-cyan-700 dark:text-cyan-300 cursor-pointer"
                  >
                    Akila Preset (Balance, Orders, GT Merge, Ready to PDI)
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap gap-3">
                {FGS_TAB_OPTIONS.map((tab) => (
                  <label
                    key={tab.key}
                    className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-300 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={newAllowedTabs.includes(tab.key)}
                      onChange={() =>
                        setNewAllowedTabs((prev) => toggleTab(prev, tab.key))
                      }
                      className="h-3.5 w-3.5 accent-indigo-600"
                    />
                    {tab.label}
                  </label>
                ))}
              </div>
              <div className="pt-1 border-t border-slate-200/70 dark:border-slate-800">
                <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newCanDeleteCompletePdi}
                    onChange={(e) => setNewCanDeleteCompletePdi(e.target.checked)}
                    className="h-3.5 w-3.5 accent-rose-600"
                  />
                  Allow Removing Complete PDI Orders (Purge Barcodes Across System)
                </label>
              </div>
            </div>
          )}
        </form>
      </div>

      {/* Users Table */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
        <div className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/80 px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              System Users ({users.length})
            </h3>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 uppercase text-[11px]">
              <tr>
                <th className="px-4 py-2.5">Username</th>
                <th className="px-4 py-2.5">Full Name</th>
                <th className="px-4 py-2.5">Role / Department</th>
                <th className="px-4 py-2.5">Permissions</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">New Password</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-8 text-center text-slate-500 dark:text-slate-400"
                  >
                    Loading users...
                  </td>
                </tr>
              ) : (
                users.map((u) => {
                  const isEditing = editingUsername === u.username;
                  const isSelf = u.username === currentUsername;
                  return (
                    <tr
                      key={u.username}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-4 py-2.5 font-mono font-bold text-slate-900 dark:text-white whitespace-nowrap">
                        {u.username}
                        {isSelf && (
                          <span className="ml-1.5 rounded bg-indigo-100 dark:bg-indigo-950 px-1.5 py-0.5 text-[10px] text-indigo-700 dark:text-indigo-300">
                            You
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-2.5">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editFullName}
                            onChange={(e) => setEditFullName(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1 text-xs"
                          />
                        ) : (
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            {u.fullName}
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-2.5">
                        {isEditing ? (
                          <select
                            value={editRole}
                            disabled={isSelf}
                            onChange={(e) => {
                              const r = e.target.value as ClientUser["role"];
                              setEditRole(r);
                              setEditDepartment(
                                r === "admin"
                                  ? "Administration"
                                  : r === "fgs"
                                  ? "FGS"
                                  : r === "planning"
                                  ? "Planning"
                                  : "FGS & Planning"
                              );
                            }}
                            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1 text-xs"
                          >
                            <option value="fgs">FGS Department</option>
                            <option value="planning">Planning Department</option>
                            <option value="both">FGS &amp; Planning</option>
                            <option value="admin">Admin</option>
                          </select>
                        ) : (
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${ROLE_BADGE[u.role]}`}
                          >
                            {u.role === "admin" && (
                              <Shield className="h-3 w-3" />
                            )}
                            {ROLE_LABELS[u.role]}
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-2.5">
                        {isEditing ? (
                          <div className="space-y-2">
                            <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                              <input
                                type="checkbox"
                                checked={editReadOnly}
                                disabled={editRole === "admin"}
                                onChange={(e) =>
                                  setEditReadOnly(e.target.checked)
                                }
                                className="h-3.5 w-3.5 accent-indigo-600"
                              />
                              View Only
                            </label>
                            {(editRole === "fgs" || editRole === "both") && (
                              <div className="space-y-1.5 rounded-lg border border-slate-200 dark:border-slate-700 p-2 bg-slate-50 dark:bg-slate-950/60">
                                <div className="flex flex-wrap gap-2">
                                  {FGS_TAB_OPTIONS.map((tab) => (
                                    <label
                                      key={tab.key}
                                      className="inline-flex items-center gap-1 text-[10px] font-medium cursor-pointer"
                                    >
                                      <input
                                        type="checkbox"
                                        checked={editAllowedTabs.includes(tab.key)}
                                        onChange={() =>
                                          setEditAllowedTabs((prev) =>
                                            toggleTab(prev, tab.key)
                                          )
                                        }
                                        className="h-3 w-3 accent-indigo-600"
                                      />
                                      {tab.label}
                                    </label>
                                  ))}
                                </div>
                                <label className="inline-flex items-center gap-1 text-[10px] font-semibold text-rose-700 dark:text-rose-300 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={editCanDeleteCompletePdi}
                                    onChange={(e) =>
                                      setEditCanDeleteCompletePdi(e.target.checked)
                                    }
                                    className="h-3 w-3 accent-rose-600"
                                  />
                                  Remove Complete PDI
                                </label>
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-1">
                            {u.readOnly ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                                <Eye className="h-3 w-3" />
                                View Only
                              </span>
                            ) : (
                              <span className="rounded-full bg-emerald-100 dark:bg-emerald-950/60 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                                Full Access
                              </span>
                            )}
                            {(u.role === "admin" ||
                              u.username.toLowerCase() === "dhammika" ||
                              u.canDeleteCompletePdi) && (
                              <span className="rounded-full bg-rose-100 dark:bg-rose-950/70 px-2 py-0.5 text-[10px] font-semibold text-rose-700 dark:text-rose-300">
                                PDI Purge
                              </span>
                            )}
                            {u.allowedTabs && u.allowedTabs.length > 0 && (
                              <span className="rounded-full bg-indigo-100 dark:bg-indigo-950/70 px-2 py-0.5 text-[10px] font-medium text-indigo-700 dark:text-indigo-300">
                                {u.allowedTabs.length} Tabs
                              </span>
                            )}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-2.5">
                        {isEditing ? (
                          <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                            <input
                              type="checkbox"
                              checked={editActive}
                              disabled={isSelf}
                              onChange={(e) => setEditActive(e.target.checked)}
                              className="h-3.5 w-3.5 accent-emerald-600"
                            />
                            Active
                          </label>
                        ) : u.active ? (
                          <span className="rounded-full bg-emerald-100 dark:bg-emerald-950/70 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                            Active
                          </span>
                        ) : (
                          <span className="rounded-full bg-red-100 dark:bg-red-950/70 px-2 py-0.5 text-[11px] font-semibold text-red-700 dark:text-red-300">
                            Disabled
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-2.5">
                        {isEditing ? (
                          <input
                            type="password"
                            value={editPassword}
                            onChange={(e) => setEditPassword(e.target.value)}
                            placeholder="Leave blank to keep"
                            className="w-36 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1 text-xs"
                          />
                        ) : (
                          <span className="text-slate-400">••••••••</span>
                        )}
                      </td>

                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        {isEditing ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={savingEdit}
                              onClick={() => handleSaveEdit(u.username)}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500 cursor-pointer"
                            >
                              <Save className="h-3 w-3" />
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingUsername(null)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2 py-1 text-[11px] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            >
                              <X className="h-3 w-3" />
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => startEdit(u)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                            >
                              <Edit3 className="h-3 w-3" />
                              Edit
                            </button>
                            {!isSelf && (
                              <button
                                type="button"
                                onClick={() => handleDelete(u.username)}
                                className="inline-flex items-center gap-1 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-2.5 py-1 text-[11px] font-medium text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-950/70 cursor-pointer"
                              >
                                <Trash2 className="h-3 w-3" />
                                Delete
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
