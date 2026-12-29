import crypto from "node:crypto";
import type { AppSettings, CarrierCode, ShipmentStatus, TrackingEvent } from "./types";
import {
  CARRIER_MAP,
  detectCarrierByNumber,
  extractCourierPhone,
  extractPickupCode,
  getCarrierInfo,
} from "./carriers";

export interface TrackingQueryResult {
  carrierCode: CarrierCode;
  carrierName: string;
  status: ShipmentStatus;
  pickupCode: string;
  courierPhone: string;
  latestEvent: string;
  latestEventTime: string;
  events: TrackingEvent[];
}

function formatDateTime(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function inferStatusFromEvents(
  events: TrackingEvent[],
  staleHours: number,
  rawStateHint?: ShipmentStatus
): ShipmentStatus {
  if (events.length === 0) return rawStateHint || "pending";

  const latest = events[0];
  const text = latest.description || "";

  if (/已签收|本人签收|代签收|门卫签收|已取件/.test(text) && !/待取件|暂存|驿站代收|快递柜/.test(text)) {
    return "delivered";
  }
  if (/取件码|提货码|菜鸟驿站|丰巢|快递柜|代收点|待取件|妈妈驿站|兔喜/.test(text)) {
    return "pickup";
  }
  if (/正在派件|派送中|派件员|为您派送/.test(text)) {
    return "delivering";
  }
  if (/退回|拒收|疑难|异常|破损|遗失|滞留|联系不上/.test(text)) {
    return "exception";
  }

  // Check timeout / stale warning
  if (latest.eventTime) {
    const parsedTime = new Date(latest.eventTime.replace(" ", "T")).getTime();
    if (!Number.isNaN(parsedTime)) {
      const diffHours = (Date.now() - parsedTime) / (1000 * 60 * 60);
      if (diffHours > staleHours && rawStateHint !== "delivered") {
        return "exception";
      }
    }
  }

  return rawStateHint || "in_transit";
}

function hashString(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = (hash * 31 + input.charCodeAt(i)) >>> 0;
  }
  return hash;
}

/**
 * Built-in mock provider so the user can test every state immediately without paying for API keys.
 */
function queryMockProvider(
  trackingNo: string,
  carrierCode: CarrierCode,
  staleHours: number
): TrackingQueryResult {
  const detectedCode =
    carrierCode === "auto" ? detectCarrierByNumber(trackingNo) : carrierCode;
  const finalCode: CarrierCode = detectedCode === "auto" ? "zto" : detectedCode;
  const carrierInfo = getCarrierInfo(finalCode);

  const hash = hashString(trackingNo);
  const scenario = hash % 5; // 0: pickup, 1: delivering, 2: in_transit, 3: delivered, 4: exception(stale)
  const now = Date.now();
  const hoursAgo = (h: number) => formatDateTime(new Date(now - h * 3600 * 1000));

  const cities = [
    ["杭州市", "上海市"],
    ["深圳市", "广州市"],
    ["苏州市", "北京市"],
    ["成都市", "重庆市"],
    ["东莞市", "南京市"],
  ];
  const [fromCity, toCity] = cities[hash % cities.length];

  let events: TrackingEvent[] = [];

  if (scenario === 0) {
    const codeA = (hash % 9) + 1;
    const codeB = ((hash >> 3) % 5) + 1;
    const codeC = String(1000 + (hash % 8999));
    events = [
      {
        eventTime: hoursAgo(1.2),
        description: `快件已暂存至【${toCity}阳光花园菜鸟驿站】，凭取件码 ${codeA}-${codeB}-${codeC} 取件，联系电话 13800138000`,
        location: toCity,
      },
      {
        eventTime: hoursAgo(4.5),
        description: `【${toCity}】${carrierInfo.name}派件员 张师傅（13912345678）正在为您派送`,
        location: toCity,
      },
      {
        eventTime: hoursAgo(11),
        description: `快件已到达【${toCity}分拨中心】`,
        location: toCity,
      },
      {
        eventTime: hoursAgo(23),
        description: `快件已从【${fromCity}转运中心】发出，下一站【${toCity}分拨中心】`,
        location: fromCity,
      },
      {
        eventTime: hoursAgo(29),
        description: `【${fromCity}】${carrierInfo.name}已揽收`,
        location: fromCity,
      },
    ];
  } else if (scenario === 1) {
    const phoneSuffix = String(1000 + (hash % 8999));
    events = [
      {
        eventTime: hoursAgo(0.6),
        description: `【${toCity}】快递员 李师傅（1368888${phoneSuffix}）正在派送中，请保持电话畅通`,
        location: toCity,
      },
      {
        eventTime: hoursAgo(5),
        description: `快件已到达【${toCity}朝阳营业部】`,
        location: toCity,
      },
      {
        eventTime: hoursAgo(16),
        description: `快件已离开【${fromCity}中转部】，正发往【${toCity}】`,
        location: fromCity,
      },
      {
        eventTime: hoursAgo(22),
        description: `【${fromCity}】${carrierInfo.name}已揽收`,
        location: fromCity,
      },
    ];
  } else if (scenario === 2) {
    events = [
      {
        eventTime: hoursAgo(3.5),
        description: `快件已从【${fromCity}华东枢纽中心】发出，预计明天到达【${toCity}】`,
        location: fromCity,
      },
      {
        eventTime: hoursAgo(9),
        description: `快件已到达【${fromCity}华东枢纽中心】`,
        location: fromCity,
      },
      {
        eventTime: hoursAgo(14),
        description: `【${fromCity}】${carrierInfo.name}网点已揽收`,
        location: fromCity,
      },
    ];
  } else if (scenario === 3) {
    events = [
      {
        eventTime: hoursAgo(18),
        description: `【${toCity}】快件已签收，签收人：本人签收，感谢使用${carrierInfo.name}`,
        location: toCity,
      },
      {
        eventTime: hoursAgo(22),
        description: `【${toCity}】派件员 王师傅（13766669999）正在派送中`,
        location: toCity,
      },
      {
        eventTime: hoursAgo(36),
        description: `快件已到达【${toCity}分拨中心】`,
        location: toCity,
      },
      {
        eventTime: hoursAgo(52),
        description: `【${fromCity}】${carrierInfo.name}已揽收`,
        location: fromCity,
      },
    ];
  } else {
    // Stale / exception (> 48h no update)
    events = [
      {
        eventTime: hoursAgo(staleHours + 14),
        description: `快件在【${fromCity}转运中心】滞留，超过${staleHours}小时未更新，建议联系快递客服核实`,
        location: fromCity,
      },
      {
        eventTime: hoursAgo(staleHours + 24),
        description: `【${fromCity}】${carrierInfo.name}已揽收`,
        location: fromCity,
      },
    ];
  }

  const latest = events[0];
  let pickupCode = "";
  let courierPhone = "";
  for (const ev of events) {
    if (!pickupCode) pickupCode = extractPickupCode(ev.description);
    if (!courierPhone) courierPhone = extractCourierPhone(ev.description);
  }

  return {
    carrierCode: finalCode,
    carrierName: carrierInfo.name,
    status: inferStatusFromEvents(events, staleHours),
    pickupCode,
    courierPhone,
    latestEvent: latest?.description || "",
    latestEventTime: latest?.eventTime || "",
    events,
  };
}

/**
 * Aliyun Market Express API (https://wuliu.market.alicloudapi.com/kdi)
 */
async function queryAliyunProvider(
  trackingNo: string,
  carrierCode: CarrierCode,
  phoneLast4: string,
  settings: AppSettings
): Promise<TrackingQueryResult> {
  if (!settings.aliyunAppCode) {
    throw new Error("未配置阿里云市场 AppCode，请先在「设置」中填写");
  }

  const info = CARRIER_MAP[carrierCode] || CARRIER_MAP.auto;
  let noParam = trackingNo;
  if ((carrierCode === "sf" || trackingNo.startsWith("SF")) && phoneLast4) {
    noParam = `${trackingNo}:${phoneLast4}`;
  }

  const url = new URL("https://wuliu.market.alicloudapi.com/kdi");
  url.searchParams.set("no", noParam);
  if (info.aliyunCode) {
    url.searchParams.set("type", info.aliyunCode);
  }

  const res = await fetch(url.toString(), {
    headers: {
      Authorization: `APPCODE ${settings.aliyunAppCode}`,
    },
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error(`阿里云物流接口请求失败 (HTTP ${res.status})`);
  }

  const json = (await res.json()) as {
    status: string;
    msg: string;
    result?: {
      expName?: string;
      deliverystatus?: string;
      list?: Array<{ time: string; status: string }>;
    };
  };

  if (json.status !== "0" || !json.result) {
    throw new Error(json.msg || "查询失败，请检查单号或手机号后4位");
  }

  const events: TrackingEvent[] = (json.result.list || []).map((item) => ({
    eventTime: item.time || "",
    description: item.status || "",
    location: "",
  }));

  const deliveryStatusMap: Record<string, ShipmentStatus> = {
    "0": "pending",
    "1": "in_transit",
    "2": "delivering",
    "3": "delivered",
    "4": "exception",
    "5": "exception",
    "6": "exception",
  };
  const hint = deliveryStatusMap[json.result.deliverystatus || ""] || undefined;

  let pickupCode = "";
  let courierPhone = "";
  for (const ev of events) {
    if (!pickupCode) pickupCode = extractPickupCode(ev.description);
    if (!courierPhone) courierPhone = extractCourierPhone(ev.description);
  }

  return {
    carrierCode,
    carrierName: json.result.expName || info.name,
    status: inferStatusFromEvents(events, settings.staleHours, hint),
    pickupCode,
    courierPhone,
    latestEvent: events[0]?.description || "暂无物流轨迹",
    latestEventTime: events[0]?.eventTime || "",
    events,
  };
}

/**
 * Kuaidi100 Poll Query API (https://poll.kuaidi100.com/poll/query.do)
 */
async function queryKuaidi100Provider(
  trackingNo: string,
  carrierCode: CarrierCode,
  phoneLast4: string,
  settings: AppSettings
): Promise<TrackingQueryResult> {
  if (!settings.kuaidi100Customer || !settings.kuaidi100Key) {
    throw new Error("未配置快递100 Customer 或 Key，请先在「设置」中填写");
  }

  const resolvedCode =
    carrierCode === "auto" ? detectCarrierByNumber(trackingNo) : carrierCode;
  const info = CARRIER_MAP[resolvedCode] || CARRIER_MAP.auto;
  if (!info.kuaidi100Code) {
    throw new Error("快递100查询需要指定快递公司，请先在包裹详情中选择快递公司");
  }

  const paramObj: Record<string, string> = {
    com: info.kuaidi100Code,
    num: trackingNo,
  };
  if (phoneLast4) {
    paramObj.phone = phoneLast4;
  }

  const param = JSON.stringify(paramObj);
  const sign = crypto
    .createHash("md5")
    .update(param + settings.kuaidi100Key + settings.kuaidi100Customer)
    .digest("hex")
    .toUpperCase();

  const body = new URLSearchParams({
    customer: settings.kuaidi100Customer,
    sign,
    param,
  });

  const res = await fetch("https://poll.kuaidi100.com/poll/query.do", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error(`快递100接口请求失败 (HTTP ${res.status})`);
  }

  const json = (await res.json()) as {
    status?: string;
    message?: string;
    state?: string;
    data?: Array<{ ftime?: string; time?: string; context: string; location?: string }>;
  };

  if (json.status !== "200" && !Array.isArray(json.data)) {
    throw new Error(json.message || "快递100查询失败");
  }

  const events: TrackingEvent[] = (json.data || []).map((item) => ({
    eventTime: item.ftime || item.time || "",
    description: item.context || "",
    location: item.location || "",
  }));

  const stateMap: Record<string, ShipmentStatus> = {
    "0": "in_transit",
    "1": "pending",
    "2": "exception",
    "3": "delivered",
    "4": "exception",
    "5": "delivering",
    "6": "exception",
  };
  const hint = stateMap[json.state || ""] || undefined;

  let pickupCode = "";
  let courierPhone = "";
  for (const ev of events) {
    if (!pickupCode) pickupCode = extractPickupCode(ev.description);
    if (!courierPhone) courierPhone = extractCourierPhone(ev.description);
  }

  return {
    carrierCode: resolvedCode,
    carrierName: info.name,
    status: inferStatusFromEvents(events, settings.staleHours, hint),
    pickupCode,
    courierPhone,
    latestEvent: events[0]?.description || "暂无物流轨迹",
    latestEventTime: events[0]?.eventTime || "",
    events,
  };
}

export async function queryCarrierTracking(
  trackingNo: string,
  carrierCode: CarrierCode,
  phoneLast4: string,
  settings: AppSettings
): Promise<TrackingQueryResult> {
  if (settings.provider === "aliyun") {
    return queryAliyunProvider(trackingNo, carrierCode, phoneLast4, settings);
  }
  if (settings.provider === "kuaidi100") {
    return queryKuaidi100Provider(trackingNo, carrierCode, phoneLast4, settings);
  }
  return queryMockProvider(trackingNo, carrierCode, settings.staleHours);
}
