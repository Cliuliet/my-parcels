"use client";

import React, { useMemo, useState } from "react";
import {
  Check,
  ClipboardPaste,
  Loader2,
  Sparkles,
  Trash2,
  X,
  AlertCircle,
} from "lucide-react";
import { CARRIERS, CARRIER_MAP, parseBatchText } from "@/lib/carriers";
import type { AppSettings, CarrierCode, ParsedImportItem } from "@/lib/types";

interface BatchImportModalProps {
  open: boolean;
  onClose: () => void;
  existingTrackingNos: Set<string>;
  settings: AppSettings;
  onImported: (summary: { createdCount: number; skippedCount: number }) => void;
}

const SAMPLE_TEXT = `顺丰 SF1428571234567 机械键盘 尾号8899
78561234901234 给老妈买的保温杯
YT9876543210987, 猫粮 5kg
京东 JDV012345678901 手机壳
JT5201314888999 咖啡豆`;

interface EditableRow extends ParsedImportItem {
  selected: boolean;
}

export default function BatchImportModal({
  open,
  onClose,
  existingTrackingNos,
  settings,
  onImported,
}: BatchImportModalProps) {
  const [step, setStep] = useState<"input" | "preview">("input");
  const [rawText, setRawText] = useState("");
  const [defaultPhone, setDefaultPhone] = useState(settings.defaultPhoneLast4 || "");
  const [rows, setRows] = useState<EditableRow[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const selectedCount = useMemo(
    () => rows.filter((r) => r.selected).length,
    [rows]
  );

  if (!open) return null;

  const handleClose = () => {
    if (submitting) return;
    setStep("input");
    setRawText("");
    setRows([]);
    setErrorMsg("");
    onClose();
  };

  const handlePasteClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setRawText((prev) => (prev ? `${prev}\n${text}` : text));
        setErrorMsg("");
      }
    } catch {
      setErrorMsg("浏览器未授予剪贴板权限，请直接在下方输入框中长按/Ctrl+V 粘贴");
    }
  };

  const handleParse = () => {
    setErrorMsg("");
    const parsed = parseBatchText(
      rawText,
      existingTrackingNos,
      defaultPhone || settings.defaultPhoneLast4
    );
    if (parsed.length === 0) {
      setErrorMsg("未识别到有效的快递单号，请确认单号为 10~24 位字母或数字组合");
      return;
    }
    setRows(
      parsed.map((item) => ({
        ...item,
        selected: !item.isDuplicate,
      }))
    );
    setStep("preview");
  };

  const updateRow = (id: string, patch: Partial<EditableRow>) => {
    setRows((prev) =>
      prev.map((row) => (row.id === id ? { ...row, ...patch } : row))
    );
  };

  const removeRow = (id: string) => {
    setRows((prev) => prev.filter((row) => row.id !== id));
  };

  const handleSubmit = async () => {
    const itemsToImport = rows
      .filter((r) => r.selected)
      .map((r) => ({
        trackingNo: r.trackingNo,
        carrierCode: r.carrierCode,
        remark: r.remark,
        phoneLast4: r.phoneLast4,
      }));

    if (itemsToImport.length === 0) {
      setErrorMsg("请至少勾选一条要导入的快递单");
      return;
    }

    setSubmitting(true);
    setErrorMsg("");
    try {
      const res = await fetch("/api/shipments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: itemsToImport, autoSync: true }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "导入失败");
      }
      onImported({
        createdCount: data.createdCount || 0,
        skippedCount: data.skippedCount || 0,
      });
      setStep("input");
      setRawText("");
      setRows([]);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "导入失败，请稍后重试");
    } finally {
      setSubmitting(false);
    }
  };

  const phonePresets = (settings.phonePresets || []).filter((p) => p.last4);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 backdrop-blur-[2px] sm:items-center sm:p-4">
      <div className="flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:max-w-3xl sm:rounded-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              批量粘贴导入快递单
            </h2>
            <p className="text-xs text-slate-500">
              {step === "input"
                ? "支持换行、逗号、Excel 两列或聊天记录直接粘贴，自动提取单号与备注"
                : `共识别 ${rows.length} 条单号，可核对快递公司与备注后导入`}
            </p>
          </div>
          <button
            onClick={handleClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
            aria-label="关闭"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {errorMsg && (
            <div className="mb-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {step === "input" ? (
            <div className="space-y-4">
              {/* Quick toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handlePasteClipboard}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
                  >
                    <ClipboardPaste className="h-3.5 w-3.5 text-blue-600" />
                    读取剪贴板
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRawText(SAMPLE_TEXT);
                      setErrorMsg("");
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-700 transition hover:bg-blue-100"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    填入示例单号
                  </button>
                  {rawText && (
                    <button
                      type="button"
                      onClick={() => setRawText("")}
                      className="text-xs text-slate-400 hover:text-slate-600"
                    >
                      清空
                    </button>
                  )}
                </div>

                {/* Default phone last 4 */}
                <div className="flex items-center gap-1.5 text-xs text-slate-600">
                  <span>顺丰/中通默认手机后4位：</span>
                  <input
                    type="text"
                    maxLength={4}
                    value={defaultPhone}
                    onChange={(e) =>
                      setDefaultPhone(e.target.value.replace(/\D/g, "").slice(0, 4))
                    }
                    placeholder="选填"
                    className="w-16 rounded-md border border-slate-200 px-2 py-1 text-center text-xs focus:border-blue-500 focus:outline-none"
                  />
                  {phonePresets.map((preset) => (
                    <button
                      key={`${preset.label}-${preset.last4}`}
                      type="button"
                      onClick={() => setDefaultPhone(preset.last4)}
                      className={`rounded-md px-2 py-1 text-xs transition ${
                        defaultPhone === preset.last4
                          ? "bg-blue-600 text-white"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      {preset.label}({preset.last4})
                    </button>
                  ))}
                </div>
              </div>

              <textarea
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                rows={9}
                placeholder={`在此批量粘贴快递单号，支持每行一条或逗号/空格分隔，例如：\nSF1234567890123 机械键盘\n中通 78123456789012 给家里买的牛奶\nYT9876543210987, 猫粮`}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 font-mono text-sm leading-relaxed text-slate-800 placeholder:font-sans placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/15"
              />

              <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-500">
                <p className="font-medium text-slate-700">智能识别小技巧：</p>
                <ul className="mt-1 list-inside list-disc space-y-0.5">
                  <li>同一行里单号旁边的文字（如商品名、收件人）会自动提取为「备注」</li>
                  <li>自动过滤 11 位手机号和重复单号，并按单号前缀识别顺丰、京东、圆通、中通、极兔等</li>
                  <li>如果某单需要指定尾号，可在行末写「尾号1234」或在下一步预览表中修改</li>
                </ul>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {rows.map((row) => {
                const carrier = CARRIER_MAP[row.carrierCode] || CARRIER_MAP.auto;
                return (
                  <div
                    key={row.id}
                    className={`rounded-xl border p-3 transition ${
                      row.isDuplicate
                        ? "border-slate-200 bg-slate-50/80 opacity-75"
                        : row.selected
                        ? "border-blue-200 bg-blue-50/20"
                        : "border-slate-200 bg-white"
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={row.selected}
                        disabled={row.isDuplicate}
                        onChange={(e) =>
                          updateRow(row.id, { selected: e.target.checked })
                        }
                        className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      />

                      <span className="font-mono text-sm font-semibold text-slate-900">
                        {row.trackingNo}
                      </span>

                      {row.isDuplicate && (
                        <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                          已存在/重复
                        </span>
                      )}

                      <div className="ml-auto flex items-center gap-1.5">
                        <select
                          value={row.carrierCode}
                          onChange={(e) =>
                            updateRow(row.id, {
                              carrierCode: e.target.value as CarrierCode,
                              carrierName:
                                CARRIER_MAP[e.target.value as CarrierCode]?.name ||
                                "自动识别",
                            })
                          }
                          className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
                        >
                          {CARRIERS.map((c) => (
                            <option key={c.code} value={c.code}>
                              {c.name}
                            </option>
                          ))}
                        </select>

                        <button
                          type="button"
                          onClick={() => removeRow(row.id)}
                          className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          title="移除"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-3">
                      <input
                        type="text"
                        value={row.remark}
                        onChange={(e) => updateRow(row.id, { remark: e.target.value })}
                        placeholder="备注（如：机械键盘、给家里的）"
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none sm:col-span-2"
                      />
                      <input
                        type="text"
                        maxLength={4}
                        value={row.phoneLast4}
                        onChange={(e) =>
                          updateRow(row.id, {
                            phoneLast4: e.target.value.replace(/\D/g, "").slice(0, 4),
                          })
                        }
                        placeholder={
                          carrier.needsPhoneLast4
                            ? "手机后4位（建议填）"
                            : "手机后4位（选填）"
                        }
                        className={`rounded-lg border px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none ${
                          carrier.needsPhoneLast4 && !row.phoneLast4
                            ? "border-amber-300 bg-amber-50/50 text-amber-900 placeholder:text-amber-600/70"
                            : "border-slate-200 bg-white text-slate-800"
                        }`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/70 px-5 py-3.5">
          {step === "input" ? (
            <>
              <span className="text-xs text-slate-500">
                支持一次粘贴数十条单号
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleClose}
                  className="rounded-xl px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-200/70"
                >
                  取消
                </button>
                <button
                  type="button"
                  onClick={handleParse}
                  disabled={!rawText.trim()}
                  className="rounded-xl bg-blue-600 px-5 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  下一步：智能解析
                </button>
              </div>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setStep("input")}
                disabled={submitting}
                className="rounded-xl px-3.5 py-2 text-sm font-medium text-slate-600 hover:bg-slate-200/70"
              >
                返回修改文本
              </button>
              <button
                type="button"
                onClick={handleSubmit}
                disabled={submitting || selectedCount === 0}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    正在导入并查询...
                  </>
                ) : (
                  <>
                    <Check className="h-4 w-4" />
                    确认导入 {selectedCount} 条
                  </>
                )}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
