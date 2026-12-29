"use client";

import React, { useEffect, useState } from "react";
import {
  Archive,
  CheckCircle2,
  Copy,
  Loader2,
  MapPin,
  Phone,
  RefreshCw,
  Save,
  Trash2,
  X,
} from "lucide-react";
import { CARRIERS, getCarrierInfo, STATUS_META } from "@/lib/carriers";
import type { CarrierCode, Shipment } from "@/lib/types";

interface ShipmentDetailDrawerProps {
  shipmentId: number | null;
  onClose: () => void;
  onUpdated: () => void;
  onToast: (msg: string) => void;
}

export default function ShipmentDetailDrawer({
  shipmentId,
  onClose,
  onUpdated,
  onToast,
}: ShipmentDetailDrawerProps) {
  const [shipment, setShipment] = useState<Shipment | null>(null);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [saving, setSaving] = useState(false);

  const [remark, setRemark] = useState("");
  const [carrierCode, setCarrierCode] = useState<CarrierCode>("auto");
  const [phoneLast4, setPhoneLast4] = useState("");

  useEffect(() => {
    if (!shipmentId) {
      setShipment(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    fetch(`/api/shipments/${shipmentId}`)
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        if (data.shipment) {
          setShipment(data.shipment);
          setRemark(data.shipment.remark || "");
          setCarrierCode(data.shipment.carrierCode || "auto");
          setPhoneLast4(data.shipment.phoneLast4 || "");
        }
      })
      .catch(() => {
        if (!cancelled) onToast("加载快递详情失败");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [shipmentId, onToast]);

  if (!shipmentId) return null;

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onToast(`已复制${label}：${text}`);
    } catch {
      onToast("复制失败，请手动长按复制");
    }
  };

  const handleSaveMeta = async () => {
    if (!shipment) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/shipments/${shipment.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ remark, carrierCode, phoneLast4 }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "保存失败");
      setShipment(data.shipment);
      onUpdated();
      onToast("已保存修改");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "保存失败");
    } finally {
      setSaving(false);
    }
  };

  const handleSync = async () => {
    if (!shipment) return;
    setSyncing(true);
    try {
      const res = await fetch(`/api/shipments/${shipment.id}/sync`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "刷新失败");
      setShipment(data.shipment);
      onUpdated();
      onToast("物流轨迹已更新");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "刷新失败");
    } finally {
      setSyncing(false);
    }
  };

  const handleMarkDelivered = async () => {
    if (!shipment) return;
    try {
      const res = await fetch(`/api/shipments/${shipment.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "delivered" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "操作失败");
      setShipment(data.shipment);
      onUpdated();
      onToast("已标记为已签收");
    } catch {
      onToast("操作失败");
    }
  };

  const handleToggleArchive = async () => {
    if (!shipment) return;
    const nextArchived = !shipment.isArchived;
    try {
      const res = await fetch(`/api/shipments/${shipment.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isArchived: nextArchived }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "操作失败");
      setShipment(data.shipment);
      onUpdated();
      onToast(nextArchived ? "已归档包裹" : "已取消归档");
    } catch {
      onToast("操作失败");
    }
  };

  const handleDelete = async () => {
    if (!shipment) return;
    if (!window.confirm(`确定要删除单号 ${shipment.trackingNo} 吗？`)) return;
    try {
      const res = await fetch(`/api/shipments/${shipment.id}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("删除失败");
      onUpdated();
      onClose();
      onToast("已删除该快递单");
    } catch {
      onToast("删除失败");
    }
  };

  const carrier = shipment ? getCarrierInfo(shipment.carrierCode) : null;
  const statusMeta = shipment ? STATUS_META[shipment.status] : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-end bg-slate-900/45 backdrop-blur-[2px] sm:items-stretch"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:max-h-full sm:w-[460px] sm:rounded-none">
        {/* Top bar */}
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">物流详情</h2>
          <div className="flex items-center gap-1.5">
            {shipment && (
              <button
                type="button"
                onClick={handleSync}
                disabled={syncing}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${syncing ? "animate-spin text-blue-600" : ""}`}
                />
                刷新
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              aria-label="关闭"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5">
          {loading || !shipment ? (
            <div className="flex h-48 items-center justify-center text-slate-400">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
          ) : (
            <div className="space-y-5">
              {/* Summary Header */}
              <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-md px-2 py-0.5 text-xs font-semibold ${
                        carrier?.color || "bg-slate-200 text-slate-700"
                      }`}
                    >
                      {shipment.carrierName}
                    </span>
                    {statusMeta && (
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${statusMeta.badgeClass}`}
                      >
                        {statusMeta.label}
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-2.5 flex items-center justify-between gap-2">
                  <span className="font-mono text-base font-bold tracking-wide text-slate-900">
                    {shipment.trackingNo}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyText(shipment.trackingNo, "单号")}
                    className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-medium text-slate-600 shadow-xs ring-1 ring-slate-200 hover:bg-slate-50"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    复制
                  </button>
                </div>

                {/* Pickup code banner */}
                {shipment.pickupCode && (
                  <div className="mt-3 flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5">
                    <div>
                      <div className="text-[11px] font-medium text-amber-700">
                        取件码
                      </div>
                      <div className="font-mono text-xl font-bold tracking-wider text-amber-900">
                        {shipment.pickupCode}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyText(shipment.pickupCode, "取件码")}
                      className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-600"
                    >
                      复制取件码
                    </button>
                  </div>
                )}

                {/* Courier phone */}
                {shipment.courierPhone && (
                  <a
                    href={`tel:${shipment.courierPhone}`}
                    className="mt-3 flex items-center justify-between rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2 text-xs font-medium text-sky-800 hover:bg-sky-100"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Phone className="h-3.5 w-3.5" />
                      派件员电话：{shipment.courierPhone}
                    </span>
                    <span className="underline">一键拨打</span>
                  </a>
                )}
              </div>

              {/* Editable info */}
              <div className="space-y-2.5 rounded-2xl border border-slate-200/80 p-4">
                <div className="text-xs font-semibold text-slate-500">
                  包裹备注与查询参数
                </div>
                <input
                  type="text"
                  value={remark}
                  onChange={(e) => setRemark(e.target.value)}
                  placeholder="添加备注（如：机械键盘、给家里的）"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-800 focus:border-blue-500 focus:outline-none"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={carrierCode}
                    onChange={(e) => setCarrierCode(e.target.value as CarrierCode)}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
                  >
                    {CARRIERS.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    maxLength={4}
                    value={phoneLast4}
                    onChange={(e) =>
                      setPhoneLast4(e.target.value.replace(/\D/g, "").slice(0, 4))
                    }
                    placeholder="手机后4位（顺丰等）"
                    className="rounded-lg border border-slate-200 px-2.5 py-2 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleSaveMeta}
                    disabled={saving}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                  >
                    {saving ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Save className="h-3.5 w-3.5" />
                    )}
                    保存修改
                  </button>

                  <div className="flex items-center gap-1.5">
                    {shipment.status !== "delivered" && (
                      <button
                        type="button"
                        onClick={handleMarkDelivered}
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        已签收
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleToggleArchive}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                    >
                      <Archive className="h-3.5 w-3.5" />
                      {shipment.isArchived ? "取消归档" : "归档"}
                    </button>
                    <button
                      type="button"
                      onClick={handleDelete}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      删除
                    </button>
                  </div>
                </div>
              </div>

              {/* Tracking Timeline */}
              <div>
                <h3 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-slate-800">
                  <MapPin className="h-4 w-4 text-blue-600" />
                  物流轨迹
                </h3>

                {!shipment.events || shipment.events.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 py-8 text-center text-xs text-slate-400">
                    暂无物流轨迹，点击右上角「刷新」获取最新进度
                  </div>
                ) : (
                  <ol className="relative ml-2 border-l-2 border-slate-200 pl-5">
                    {shipment.events.map((ev, idx) => (
                      <li key={ev.id || idx} className="mb-5 last:mb-0">
                        <span
                          className={`absolute -left-[9px] flex h-4 w-4 items-center justify-center rounded-full ring-4 ring-white ${
                            idx === 0 ? "bg-blue-600" : "bg-slate-300"
                          }`}
                        />
                        <div className="text-xs font-medium text-slate-400">
                          {ev.eventTime}
                        </div>
                        <p
                          className={`mt-1 text-sm leading-relaxed ${
                            idx === 0
                              ? "font-medium text-slate-900"
                              : "text-slate-600"
                          }`}
                        >
                          {ev.description}
                        </p>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
