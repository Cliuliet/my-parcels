import { NextRequest, NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth";
import {
  createShipmentsBatch,
  getSettings,
  listShipments,
  saveTrackingResult,
} from "@/lib/db";
import { queryCarrierTracking } from "@/lib/providers";
import type { CarrierCode } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const denied = await requireApiAuth();
  if (denied) return denied;
  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status") || "all";
    const search = searchParams.get("search") || "";
    const archived = searchParams.get("archived") === "1";

    const data = listShipments({ status, search, archived });
    return NextResponse.json(data);
  } catch (error) {
    console.error("GET /api/shipments error:", error);
    return NextResponse.json(
      { error: "读取快递列表失败" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const denied = await requireApiAuth();
  if (denied) return denied;
  try {
    const body = (await request.json()) as {
      items?: Array<{
        trackingNo: string;
        carrierCode?: CarrierCode;
        remark?: string;
        phoneLast4?: string;
      }>;
      autoSync?: boolean;
    };

    const items = Array.isArray(body.items) ? body.items : [];
    if (items.length === 0) {
      return NextResponse.json(
        { error: "请至少提供一条快递单号" },
        { status: 400 }
      );
    }

    const { created, skipped } = createShipmentsBatch(items);

    const shouldSync = body.autoSync !== false;
    const synced: typeof created = [];
    const syncErrors: Array<{ trackingNo: string; error: string }> = [];

    if (shouldSync && created.length > 0) {
      const settings = getSettings();
      await Promise.all(
        created.map(async (item) => {
          try {
            const result = await queryCarrierTracking(
              item.trackingNo,
              item.carrierCode,
              item.phoneLast4 || settings.defaultPhoneLast4,
              settings
            );
            const updated = saveTrackingResult(item.id, result);
            if (updated) synced.push(updated);
          } catch (err) {
            synced.push(item);
            syncErrors.push({
              trackingNo: item.trackingNo,
              error: err instanceof Error ? err.message : "查询失败",
            });
          }
        })
      );
    } else {
      synced.push(...created);
    }

    return NextResponse.json({
      createdCount: created.length,
      skippedCount: skipped.length,
      skipped,
      shipments: synced,
      syncErrors,
    });
  } catch (error) {
    console.error("POST /api/shipments error:", error);
    return NextResponse.json(
      { error: "批量导入快递单失败" },
      { status: 500 }
    );
  }
}
