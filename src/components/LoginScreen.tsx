"use client";

import React, { useState } from "react";
import { Lock, User, LogIn, AlertCircle, Sun, Moon } from "lucide-react";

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

export interface ClientUser {
  username: string;
  fullName: string;
  role: "admin" | "fgs" | "planning" | "both";
  department: string;
  readOnly: boolean;
  active: boolean;
  allowedTabs?: FgsTabKey[];
  canDeleteCompletePdi?: boolean;
}

export interface ClientPermissions {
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

interface LoginScreenProps {
  theme: "light" | "dark";
  onToggleTheme: (next: "light" | "dark") => void;
  onLoginSuccess: (user: ClientUser, permissions: ClientPermissions) => void;
}

export default function LoginScreen({
  theme,
  onToggleTheme,
  onLoginSuccess,
}: LoginScreenProps) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!username.trim() || !password) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: username.trim(),
          password,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Invalid login credentials.");
      }
      onLoginSuccess(data.user, data.permissions);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Login failed.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col justify-center items-center bg-slate-100 dark:bg-slate-950 px-4 py-8 transition-colors">
      <div className="w-full max-w-md space-y-5">
        {/* Theme Switcher */}
        <div className="flex justify-end">
          <div className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5 text-xs font-semibold shadow-xs">
            <button
              type="button"
              onClick={() => onToggleTheme("light")}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 transition-all cursor-pointer ${
                theme === "light"
                  ? "bg-slate-100 text-amber-600 shadow-xs"
                  : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <Sun className="h-3.5 w-3.5" />
              Light
            </button>
            <button
              type="button"
              onClick={() => onToggleTheme("dark")}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 transition-all cursor-pointer ${
                theme === "dark"
                  ? "bg-slate-800 text-indigo-300 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Moon className="h-3.5 w-3.5" />
              Dark
            </button>
          </div>
        </div>

        {/* Card */}
        <div className="rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-7 shadow-xl shadow-slate-200/50 dark:shadow-black/40">
          {/* Logo */}
          <div className="flex flex-col items-center text-center">
            <div className="rounded-2xl bg-white p-3 shadow-sm ring-1 ring-slate-200/80">
              <img
                src="/sun-tws-logo.jpg"
                alt="SUN-TWS Logo"
                className="h-14 w-auto object-contain"
              />
            </div>
            <h1 className="mt-4 text-lg font-bold tracking-tight text-slate-900 dark:text-white">
              FGS &amp; Planning Operations Portal
            </h1>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Sign in with your account to continue
            </p>
          </div>

          {errorMsg && (
            <div className="mt-4 flex items-center gap-2 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-800 dark:text-red-200">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Username
              </label>
              <div className="relative">
                <User className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  autoFocus
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Enter username (e.g. admin, dimuthu, avishka, dhammika)"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-10 pr-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-10 pr-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || !username.trim() || !password}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:from-indigo-500 hover:to-blue-500 disabled:opacity-50 cursor-pointer transition-all"
            >
              <LogIn className="h-4 w-4" />
              {submitting ? "Signing in..." : "Sign In"}
            </button>
          </form>
        </div>

        <p className="text-center text-[11px] text-slate-500 dark:text-slate-500">
          SUN-TWS &middot; Sun Tyre &amp; Wheel Systems
        </p>
      </div>
    </div>
  );
}
