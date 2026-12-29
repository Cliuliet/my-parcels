import { NextRequest, NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth";
import { getSettings, listShipments, saveTrackingResult } from "@/lib/db";
import { queryCarrierTracking } from "@/lib/providers";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const denied = await requireApiAuth();
  if (denied) return denied;
  try {
    let onlyStale = false;
    try {
      const body = (await request.json()) as { onlyStale?: boolean };
      onlyStale = Boolean(body?.onlyStale);
    } catch {
      // empty body is fine
    }

    const settings = getSettings();
    const { shipments } = listShipments({ status: "all", archived: false });

    const now = Date.now();
    const staleMs = settings.autoRefreshMinutes * 60 * 1000;

    // Never re-poll already delivered parcels to save API quota
    const targets = shipments.filter((item) => {
      if (item.status === "delivered") return false;
      if (!onlyStale) return true;
      if (!item.lastSyncedAt) return true;
      const last = new Date(item.lastSyncedAt).getTime();
      return Number.isNaN(last) || now - last >= staleMs;
    });

    let updatedCount = 0;
    const errors: Array<{ trackingNo: string; error: string }> = [];

    // Run in small batches of 5 to avoid hitting rate limits
    const batchSize = 5;
    for (let i = 0; i < targets.length; i += batchSize) {
      const slice = targets.slice(i, i + batchSize);
      await Promise.all(
        slice.map(async (item) => {
          try {
            const result = await queryCarrierTracking(
              item.trackingNo,
              item.carrierCode,
              item.phoneLast4 || settings.defaultPhoneLast4,
              settings
            );
            saveTrackingResult(item.id, result);
            updatedCount++;
          } catch (err) {
            errors.push({
              trackingNo: item.trackingNo,
              error: err instanceof Error ? err.message : "查询失败",
            });
          }
        })
      );
    }

    return NextResponse.json({
      totalChecked: targets.length,
      updatedCount,
      errors,
    });
  } catch (error) {
    console.error("POST /api/shipments/sync-all error:", error);
    return NextResponse.json({ error: "批量刷新失败" }, { status: 500 });
  }
}
