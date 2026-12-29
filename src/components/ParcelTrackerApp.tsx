"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  ClipboardPlus,
  Copy,
  Loader2,
  LogOut,
  Package,
  RefreshCw,
  Search,
  Settings,
  Truck,
  X,
} from "lucide-react";
import { getCarrierInfo, STATUS_META } from "@/lib/carriers";
import type { AppSettings, Shipment, ShipmentCounts } from "@/lib/types";
import BatchImportModal from "./BatchImportModal";
import ShipmentDetailDrawer from "./ShipmentDetailDrawer";
import SettingsModal from "./SettingsModal";

const INITIAL_COUNTS: ShipmentCounts = {
  all: 0,
  pickup: 0,
  delivering: 0,
  in_transit: 0,
  pending: 0,
  exception: 0,
  delivered: 0,
  archived: 0,
};

const INITIAL_SETTINGS: AppSettings = {
  provider: "mock",
  aliyunAppCode: "",
  kuaidi100Customer: "",
  kuaidi100Key: "",
  defaultPhoneLast4: "",
  phonePresets: [
    { label: "本人", last4: "" },
    { label: "家人", last4: "" },
  ],
  staleHours: 48,
  autoRefreshMinutes: 30,
};

function formatRelativeTime(dateStr: string): string {
  if (!dateStr) return "暂无时间";
  const parsed = new Date(dateStr.replace(" ", "T")).getTime();
  if (Number.isNaN(parsed)) return dateStr;
  const diffMin = Math.floor((Date.now() - parsed) / 60000);
  if (diffMin < 1) return "刚刚";
  if (diffMin < 60) return `${diffMin} 分钟前`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} 小时前`;
  const diffDay = Math.floor(diffHour / 24);
  return `${diffDay} 天前`;
}

export default function ParcelTrackerApp() {
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [counts, setCounts] = useState<ShipmentCounts>(INITIAL_COUNTS);
  const [settings, setSettings] = useState<AppSettings>(INITIAL_SETTINGS);

  const [activeTab, setActiveTab] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [syncingAll, setSyncingAll] = useState(false);

  const [importOpen, setImportOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [toast, setToast] = useState<string>("");

  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const didAutoSyncRef = useRef(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(""), 2800);
  }, []);

  const fetchShipments = useCallback(
    async (tab = activeTab, keyword = search) => {
      try {
        const params = new URLSearchParams();
        if (tab === "archived") {
          params.set("archived", "1");
        } else {
          params.set("status", tab);
        }
        if (keyword.trim()) {
          params.set("search", keyword.trim());
        }
        const res = await fetch(`/api/shipments?${params.toString()}`, {
          cache: "no-store",
        });
        const data = await res.json();
        if (res.ok) {
          setShipments(data.shipments || []);
          setCounts(data.counts || INITIAL_COUNTS);
        }
      } catch {
        showToast("加载快递列表失败");
      } finally {
        setLoading(false);
      }
    },
    [activeTab, search, showToast]
  );

  const fetchSettings = useCallback(async () => {
    try {
      const res = await fetch("/api/settings", { cache: "no-store" });
      const data = await res.json();
      if (res.ok && data.settings) {
        setSettings(data.settings);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchShipments(activeTab, search);
    }, 150);
    return () => clearTimeout(timer);
  }, [activeTab, search, fetchShipments]);

  // On initial visit, silently refresh stale non-delivered shipments once
  useEffect(() => {
    if (didAutoSyncRef.current) return;
    didAutoSyncRef.current = true;
    fetch("/api/shipments/sync-all", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ onlyStale: true }),
    })
      .then((res) => res.json())
      .then((data) => {
        if (data?.updatedCount > 0) {
          fetchShipments();
        }
      })
      .catch(() => {});
  }, [fetchShipments]);

  const existingTrackingNos = useMemo(
    () => new Set(shipments.map((s) => s.trackingNo.toUpperCase())),
    [shipments]
  );

  const handleSyncAll = async () => {
    setSyncingAll(true);
    try {
      const res = await fetch("/api/shipments/sync-all", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ onlyStale: false }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "刷新失败");
      await fetchShipments();
      if (data.totalChecked === 0) {
        showToast("没有需要刷新的未签收包裹");
      } else {
        showToast(`已刷新 ${data.updatedCount}/${data.totalChecked} 个包裹`);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : "刷新失败");
    } finally {
      setSyncingAll(false);
    }
  };

  const handleCopy = async (
    e: React.MouseEvent,
    text: string,
    label: string
  ) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(text);
      showToast(`已复制${label}：${text}`);
    } catch {
      showToast("复制失败");
    }
  };

  const handleQuickDelivered = async (
    e: React.MouseEvent,
    shipment: Shipment
  ) => {
    e.stopPropagation();
    try {
      const res = await fetch(`/api/shipments/${shipment.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "delivered" }),
      });
      if (res.ok) {
        fetchShipments();
        showToast("已标记为已取件/签收");
      }
    } catch {
      showToast("操作失败");
    }
  };

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      window.location.href = "/login";
    } catch {
      showToast("退出登录失败");
    }
  };

  const tabs = [
    { key: "all", label: "全部", count: counts.all },
    { key: "pickup", label: "待取件", count: counts.pickup, highlight: true },
    { key: "delivering", label: "派送中", count: counts.delivering },
    { key: "in_transit", label: "运输中", count: counts.in_transit },
    { key: "exception", label: "异常/超时", count: counts.exception, danger: true },
    { key: "delivered", label: "已签收", count: counts.delivered },
    { key: "archived", label: "已归档", count: counts.archived },
  ];

  const providerLabel =
    settings.provider === "aliyun"
      ? "阿里云接口"
      : settings.provider === "kuaidi100"
      ? "快递100"
      : "演示模式";

  return (
    <div className="min-h-screen pb-24 sm:pb-12">
      {/* Sticky Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto max-w-6xl px-4 py-3 sm:px-6">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
                <Package className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-base font-bold text-slate-900 sm:text-lg">
                    快递追踪
                  </h1>
                  <button
                    type="button"
                    onClick={() => setSettingsOpen(true)}
                    className={`rounded-full px-2 py-0.5 text-[11px] font-medium transition ${
                      settings.provider === "mock"
                        ? "bg-amber-100 text-amber-800 hover:bg-amber-200"
                        : "bg-emerald-100 text-emerald-700 hover:bg-emerald-200"
                    }`}
                  >
                    {providerLabel}
                  </button>
                </div>
                <p className="hidden text-xs text-slate-500 sm:block">
                  批量粘贴导入 · 自动识别单号与取件码
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSyncAll}
                disabled={syncingAll}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 sm:text-sm"
                title="刷新所有未签收快递"
              >
                <RefreshCw
                  className={`h-4 w-4 ${syncingAll ? "animate-spin text-blue-600" : ""}`}
                />
                <span className="hidden sm:inline">刷新全部</span>
              </button>

              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 transition hover:bg-slate-50"
                title="设置"
                aria-label="设置"
              >
                <Settings className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={handleLogout}
                className="rounded-xl border border-slate-200 bg-white p-2 text-slate-500 transition hover:bg-rose-50 hover:text-rose-600"
                title="退出登录"
                aria-label="退出登录"
              >
                <LogOut className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => setImportOpen(true)}
                className="hidden items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 sm:inline-flex"
              >
                <ClipboardPlus className="h-4 w-4" />
                批量粘贴导入
              </button>
            </div>
          </div>

          {/* Search & Status Tabs */}
          <div className="mt-3 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {tabs.map((tab) => {
                const isActive = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setActiveTab(tab.key)}
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition ${
                      isActive
                        ? "bg-slate-900 text-white shadow-xs"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200/80"
                    }`}
                  >
                    <span>{tab.label}</span>
                    {tab.count > 0 && (
                      <span
                        className={`rounded-full px-1.5 py-0.2 text-[11px] font-semibold ${
                          isActive
                            ? "bg-white/20 text-white"
                            : tab.danger
                            ? "bg-rose-500 text-white"
                            : tab.highlight
                            ? "bg-amber-500 text-white"
                            : "bg-white text-slate-700"
                        }`}
                      >
                        {tab.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="搜单号、备注、取件码..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-8 text-sm text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-6xl px-4 pt-5 sm:px-6">
        {loading ? (
          <div className="flex h-64 items-center justify-center text-slate-400">
            <Loader2 className="h-7 w-7 animate-spin" />
          </div>
        ) : shipments.length === 0 ? (
          <div className="mx-auto mt-10 max-w-md rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
              {activeTab === "archived" ? (
                <Archive className="h-7 w-7" />
              ) : (
                <Truck className="h-7 w-7" />
              )}
            </div>
            <h3 className="mt-4 text-base font-semibold text-slate-900">
              {search
                ? "没有匹配的快递单"
                : activeTab === "all"
                ? "还没有导入快递单"
                : "当前分类下暂无包裹"}
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
              {search
                ? "试试换个关键词，或者清空搜索框查看全部包裹"
                : "直接复制微信聊天、购物订单里的多个单号，一键粘贴即可自动识别快递公司与备注。"}
            </p>
            {!search && activeTab !== "archived" && (
              <button
                type="button"
                onClick={() => setImportOpen(true)}
                className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"
              >
                <ClipboardPlus className="h-4 w-4" />
                立即批量粘贴导入
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
            {shipments.map((item) => {
              const carrier = getCarrierInfo(item.carrierCode);
              const statusMeta = STATUS_META[item.status] || STATUS_META.pending;

              return (
                <div
                  key={item.id}
                  onClick={() => setSelectedId(item.id)}
                  className="group flex cursor-pointer flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs transition hover:border-blue-300 hover:shadow-md active:scale-[0.995]"
                >
                  <div>
                    {/* Card top row */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-semibold ${carrier.color}`}
                        >
                          {carrier.shortName}
                        </span>
                        <h3 className="truncate text-sm font-semibold text-slate-900">
                          {item.remark || item.trackingNo}
                        </h3>
                      </div>

                      <span
                        className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${statusMeta.badgeClass}`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`}
                        />
                        {statusMeta.label}
                      </span>
                    </div>

                    {/* Pickup Code Highlight */}
                    {item.pickupCode && item.status !== "delivered" && (
                      <div className="mt-3 flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50/90 px-3 py-2">
                        <div className="flex items-baseline gap-2">
                          <span className="text-[11px] font-medium text-amber-700">
                            取件码
                          </span>
                          <span className="font-mono text-base font-bold tracking-wider text-amber-900">
                            {item.pickupCode}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={(e) =>
                              handleCopy(e, item.pickupCode, "取件码")
                            }
                            className="rounded-lg bg-white px-2 py-1 text-[11px] font-medium text-amber-800 shadow-2xs ring-1 ring-amber-200 hover:bg-amber-100"
                          >
                            复制
                          </button>
                          <button
                            type="button"
                            onClick={(e) => handleQuickDelivered(e, item)}
                            className="inline-flex items-center gap-0.5 rounded-lg bg-amber-500 px-2 py-1 text-[11px] font-semibold text-white hover:bg-amber-600"
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            已取
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Latest Event */}
                    <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-slate-600">
                      {item.status === "exception" && (
                        <AlertTriangle className="mr-1 inline h-3.5 w-3.5 text-rose-500" />
                      )}
                      {item.latestEvent || "等待同步物流进度..."}
                    </p>
                  </div>

                  {/* Card Footer */}
                  <div className="mt-3.5 flex items-center justify-between border-t border-slate-100 pt-2.5 text-[11px] text-slate-400">
                    <button
                      type="button"
                      onClick={(e) => handleCopy(e, item.trackingNo, "单号")}
                      className="inline-flex items-center gap-1 font-mono text-slate-500 hover:text-blue-600"
                      title="点击复制单号"
                    >
                      <span>{item.trackingNo}</span>
                      <Copy className="h-3 w-3 opacity-60" />
                    </button>
                    <span>{formatRelativeTime(item.latestEventTime)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Mobile Floating Action Button */}
      <button
        type="button"
        onClick={() => setImportOpen(true)}
        className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 rounded-full bg-blue-600 px-5 py-3.5 text-sm font-semibold text-white shadow-lg shadow-blue-600/30 transition hover:bg-blue-700 active:scale-95 sm:hidden"
      >
        <ClipboardPlus className="h-5 w-5" />
        批量导入
      </button>

      {/* Modals & Drawer */}
      <BatchImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        existingTrackingNos={existingTrackingNos}
        settings={settings}
        onImported={({ createdCount, skippedCount }) => {
          fetchShipments();
          const msg =
            skippedCount > 0
              ? `成功导入 ${createdCount} 条，跳过 ${skippedCount} 条重复单号`
              : `成功导入 ${createdCount} 条快递单`;
          showToast(msg);
        }}
      />

      <ShipmentDetailDrawer
        shipmentId={selectedId}
        onClose={() => setSelectedId(null)}
        onUpdated={() => fetchShipments()}
        onToast={showToast}
      />

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        onSaved={(next) => {
          setSettings(next);
          showToast("设置已保存");
        }}
      />

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-full bg-slate-900/90 px-4 py-2 text-xs font-medium text-white shadow-lg backdrop-blur-xs sm:bottom-8">
          {toast}
        </div>
      )}
    </div>
  );
}
