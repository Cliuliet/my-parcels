import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth";
import { listShipments } from "@/lib/db";
import { STATUS_META } from "@/lib/carriers";

export const dynamic = "force-dynamic";

function csvCell(value: string): string {
  const safe = (value || "").replace(/"/g, '""');
  return `"${safe}"`;
}

export async function GET() {
  const denied = await requireApiAuth();
  if (denied) return denied;
  try {
    const active = listShipments({ status: "all", archived: false }).shipments;
    const archived = listShipments({ archived: true }).shipments;
    const all = [...active, ...archived];

    const header = [
      "快递单号",
      "快递公司",
      "备注",
      "当前状态",
      "取件码",
      "手机后4位",
      "最新轨迹",
      "最新时间",
      "是否归档",
      "导入时间",
    ].join(",");

    const lines = all.map((s) =>
      [
        csvCell(s.trackingNo),
        csvCell(s.carrierName),
        csvCell(s.remark),
        csvCell(STATUS_META[s.status]?.label || s.status),
        csvCell(s.pickupCode),
        csvCell(s.phoneLast4),
        csvCell(s.latestEvent),
        csvCell(s.latestEventTime),
        csvCell(s.isArchived ? "是" : "否"),
        csvCell(s.createdAt),
      ].join(",")
    );

    // UTF-8 BOM so Excel displays Chinese characters properly
    const csv = "\uFEFF" + [header, ...lines].join("\r\n");

    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="parcels-${new Date().toISOString().slice(0, 10)}.csv"`,
      },
    });
  } catch (error) {
    console.error("GET /api/shipments/export error:", error);
    return NextResponse.json({ error: "导出失败" }, { status: 500 });
  }
}
