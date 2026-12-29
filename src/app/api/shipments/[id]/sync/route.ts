import { NextRequest, NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth";
import { getSettings, getShipmentById, saveTrackingResult } from "@/lib/db";
import { queryCarrierTracking } from "@/lib/providers";

export const dynamic = "force-dynamic";

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requireApiAuth();
  if (denied) return denied;
  try {
    const { id } = await context.params;
    const numericId = Number(id);
    if (!Number.isInteger(numericId) || numericId <= 0) {
      return NextResponse.json({ error: "无效的快递 ID" }, { status: 400 });
    }

    const shipment = getShipmentById(numericId);
    if (!shipment) {
      return NextResponse.json({ error: "未找到该快递记录" }, { status: 404 });
    }

    const settings = getSettings();
    const result = await queryCarrierTracking(
      shipment.trackingNo,
      shipment.carrierCode,
      shipment.phoneLast4 || settings.defaultPhoneLast4,
      settings
    );

    const updated = saveTrackingResult(numericId, result);
    return NextResponse.json({ shipment: updated });
  } catch (error) {
    console.error("POST /api/shipments/[id]/sync error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "刷新物流进度失败" },
      { status: 400 }
    );
  }
}
