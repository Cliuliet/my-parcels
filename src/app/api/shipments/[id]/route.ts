import { NextRequest, NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth";
import { deleteShipment, getShipmentById, updateShipment } from "@/lib/db";
import type { CarrierCode, ShipmentStatus } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(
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

    return NextResponse.json({ shipment });
  } catch (error) {
    console.error("GET /api/shipments/[id] error:", error);
    return NextResponse.json({ error: "获取快递详情失败" }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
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

    const body = (await request.json()) as Partial<{
      carrierCode: CarrierCode;
      remark: string;
      phoneLast4: string;
      status: ShipmentStatus;
      isArchived: boolean;
    }>;

    const updated = updateShipment(numericId, body);
    if (!updated) {
      return NextResponse.json({ error: "未找到该快递记录" }, { status: 404 });
    }

    return NextResponse.json({ shipment: updated });
  } catch (error) {
    console.error("PATCH /api/shipments/[id] error:", error);
    return NextResponse.json({ error: "更新快递信息失败" }, { status: 500 });
  }
}

export async function DELETE(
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

    const deleted = deleteShipment(numericId);
    if (!deleted) {
      return NextResponse.json({ error: "未找到该快递记录" }, { status: 404 });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/shipments/[id] error:", error);
    return NextResponse.json({ error: "删除快递记录失败" }, { status: 500 });
  }
}
