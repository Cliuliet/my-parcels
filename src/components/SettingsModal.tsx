"use client";

import React, { useEffect, useState } from "react";
import { Download, KeyRound, Loader2, Save, X } from "lucide-react";
import type { AppSettings, ProviderType } from "@/lib/types";

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  settings: AppSettings;
  onSaved: (next: AppSettings) => void;
}

export default function SettingsModal({
  open,
  onClose,
  settings,
  onSaved,
}: SettingsModalProps) {
  const [form, setForm] = useState<AppSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [currentPasscode, setCurrentPasscode] = useState("");
  const [newPasscode, setNewPasscode] = useState("");
  const [passMsg, setPassMsg] = useState("");
  const [changingPass, setChangingPass] = useState(false);

  useEffect(() => {
    if (open) {
      setForm({
        ...settings,
        phonePresets:
          settings.phonePresets && settings.phonePresets.length > 0
            ? settings.phonePresets
            : [
                { label: "本人", last4: "" },
                { label: "家人", last4: "" },
              ],
      });
      setError("");
      setCurrentPasscode("");
      setNewPasscode("");
      setPassMsg("");
    }
  }, [open, settings]);

  if (!open) return null;

  const handleUpdatePasscode = async () => {
    setPassMsg("");
    if (!currentPasscode.trim() || newPasscode.trim().length < 4) {
      setPassMsg("请输入当前口令，且新口令至少 4 位");
      return;
    }
    setChangingPass(true);
    try {
      const res = await fetch("/api/auth/passcode", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPasscode,
          newPasscode,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "修改失败");
      setCurrentPasscode("");
      setNewPasscode("");
      setPassMsg("登录口令已更新");
    } catch (err) {
      setPassMsg(err instanceof Error ? err.message : "修改失败");
    } finally {
      setChangingPass(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "保存设置失败");
      onSaved(data.settings);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "保存失败");
    } finally {
      setSaving(false);
    }
  };

  const updatePreset = (idx: number, field: "label" | "last4", val: string) => {
    setForm((prev) => {
      const nextPresets = [...prev.phonePresets];
      nextPresets[idx] = {
        ...nextPresets[idx],
        [field]: field === "last4" ? val.replace(/\D/g, "").slice(0, 4) : val,
      };
      return { ...prev, phonePresets: nextPresets };
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 backdrop-blur-[2px] sm:items-center sm:p-4">
      <div className="flex max-h-[90vh] w-full flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:max-w-lg sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h2 className="text-lg font-semibold text-slate-900">应用设置</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {error && (
            <div className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
              {error}
            </div>
          )}

          {/* Provider */}
          <div>
            <label className="block text-sm font-semibold text-slate-800">
              物流查询数据源
            </label>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {(
                [
                  { id: "mock", title: "模拟演示", desc: "免 Key 体验" },
                  { id: "aliyun", title: "阿里云市场", desc: "推荐·按次计费" },
                  { id: "kuaidi100", title: "快递100", desc: "官方查询接口" },
                ] as Array<{ id: ProviderType; title: string; desc: string }>
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setForm((p) => ({ ...p, provider: item.id }))}
                  className={`rounded-xl border p-2.5 text-left transition ${
                    form.provider === item.id
                      ? "border-blue-600 bg-blue-50/70 ring-1 ring-blue-600"
                      : "border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  <div className="text-xs font-semibold text-slate-900">
                    {item.title}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    {item.desc}
                  </div>
                </button>
              ))}
            </div>

            {form.provider === "aliyun" && (
              <div className="mt-3 rounded-xl bg-slate-50 p-3">
                <label className="block text-xs font-medium text-slate-700">
                  阿里云市场 AppCode（全国快递物流查询接口）
                </label>
                <input
                  type="password"
                  value={form.aliyunAppCode}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, aliyunAppCode: e.target.value }))
                  }
                  placeholder="粘贴你的 AppCode"
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
            )}

            {form.provider === "kuaidi100" && (
              <div className="mt-3 space-y-2.5 rounded-xl bg-slate-50 p-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    快递100 Customer
                  </label>
                  <input
                    type="text"
                    value={form.kuaidi100Customer}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        kuaidi100Customer: e.target.value,
                      }))
                    }
                    placeholder="填写 Customer"
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    快递100 Key
                  </label>
                  <input
                    type="password"
                    value={form.kuaidi100Key}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, kuaidi100Key: e.target.value }))
                    }
                    placeholder="填写授权 Key"
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Frequent phone last 4 */}
          <div>
            <label className="block text-sm font-semibold text-slate-800">
              常用手机号后 4 位（顺丰/中通自动填入）
            </label>
            <div className="mt-2 space-y-2">
              <div>
                <span className="text-xs text-slate-500">默认尾号：</span>
                <input
                  type="text"
                  maxLength={4}
                  value={form.defaultPhoneLast4}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      defaultPhoneLast4: e.target.value
                        .replace(/\D/g, "")
                        .slice(0, 4),
                    }))
                  }
                  placeholder="如 8899"
                  className="ml-2 w-24 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                {form.phonePresets.map((preset, idx) => (
                  <div
                    key={idx}
                    className="flex items-center gap-1.5 rounded-lg border border-slate-200 p-1.5"
                  >
                    <input
                      type="text"
                      value={preset.label}
                      onChange={(e) => updatePreset(idx, "label", e.target.value)}
                      placeholder="标签"
                      className="w-16 rounded bg-slate-50 px-2 py-1 text-xs focus:outline-none"
                    />
                    <input
                      type="text"
                      maxLength={4}
                      value={preset.last4}
                      onChange={(e) => updatePreset(idx, "last4", e.target.value)}
                      placeholder="后4位"
                      className="w-full rounded px-2 py-1 text-xs focus:outline-none"
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Refresh & alert thresholds */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                超时预警（小时）
              </label>
              <input
                type="number"
                min={12}
                max={240}
                value={form.staleHours}
                onChange={(e) =>
                  setForm((p) => ({ ...p, staleHours: Number(e.target.value) }))
                }
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-slate-400">
                超过该时长无新轨迹标为异常
              </p>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                自动刷新间隔（分钟）
              </label>
              <input
                type="number"
                min={5}
                max={720}
                value={form.autoRefreshMinutes}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    autoRefreshMinutes: Number(e.target.value),
                  }))
                }
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-slate-400">
                打开页面时按需刷新未签收件
              </p>
            </div>
          </div>

          {/* Passcode Change */}
          <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
              <KeyRound className="h-3.5 w-3.5 text-blue-600" />
              修改登录口令
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="password"
                value={currentPasscode}
                onChange={(e) => setCurrentPasscode(e.target.value)}
                placeholder="当前口令"
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
              />
              <input
                type="password"
                value={newPasscode}
                onChange={(e) => setNewPasscode(e.target.value)}
                placeholder="新口令（至少4位）"
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-500">
                {passMsg || "也可通过环境变量 AUTH_PASSCODE 固定口令"}
              </span>
              <button
                type="button"
                onClick={handleUpdatePasscode}
                disabled={changingPass}
                className="shrink-0 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
              >
                {changingPass ? "更新中..." : "更新口令"}
              </button>
            </div>
          </div>

          {/* Export */}
          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3">
            <div>
              <div className="text-xs font-semibold text-slate-800">
                数据备份导出
              </div>
              <div className="text-[11px] text-slate-500">
                导出所有快递记录为 CSV（支持 Excel 直接打开）
              </div>
            </div>
            <a
              href="/api/shipments/export"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              <Download className="h-3.5 w-3.5" />
              导出 CSV
            </a>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-200/70"
          >
            取消
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2 text-sm font-medium text-white shadow-sm hover:bg-blue-700 disabled:opacity-50"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            保存设置
          </button>
        </div>
      </div>
    </div>
  );
}
