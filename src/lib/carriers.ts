import type { CarrierCode, ParsedImportItem, ShipmentStatus } from "./types";

export interface CarrierInfo {
  code: CarrierCode;
  name: string;
  shortName: string;
  color: string;
  aliyunCode: string;
  kuaidi100Code: string;
  needsPhoneLast4?: boolean;
}

export const CARRIERS: CarrierInfo[] = [
  { code: "auto", name: "自动识别", shortName: "自动", color: "bg-slate-100 text-slate-700", aliyunCode: "", kuaidi100Code: "" },
  { code: "sf", name: "顺丰速运", shortName: "顺丰", color: "bg-zinc-900 text-white", aliyunCode: "SFEXPRESS", kuaidi100Code: "shunfeng", needsPhoneLast4: true },
  { code: "jd", name: "京东物流", shortName: "京东", color: "bg-red-600 text-white", aliyunCode: "JD", kuaidi100Code: "jd" },
  { code: "zto", name: "中通快递", shortName: "中通", color: "bg-blue-600 text-white", aliyunCode: "ZTO", kuaidi100Code: "zhongtong", needsPhoneLast4: true },
  { code: "yto", name: "圆通速递", shortName: "圆通", color: "bg-indigo-600 text-white", aliyunCode: "YTO", kuaidi100Code: "yuantong" },
  { code: "sto", name: "申通快递", shortName: "申通", color: "bg-orange-500 text-white", aliyunCode: "STO", kuaidi100Code: "shentong" },
  { code: "yd", name: "韵达快递", shortName: "韵达", color: "bg-amber-500 text-white", aliyunCode: "YUNDA", kuaidi100Code: "yunda" },
  { code: "jt", name: "极兔速递", shortName: "极兔", color: "bg-rose-600 text-white", aliyunCode: "JITU", kuaidi100Code: "jtexpress" },
  { code: "ems", name: "邮政EMS", shortName: "EMS", color: "bg-emerald-600 text-white", aliyunCode: "EMS", kuaidi100Code: "ems" },
  { code: "postb", name: "邮政快递包裹", shortName: "邮政", color: "bg-green-700 text-white", aliyunCode: "CHINAPOST", kuaidi100Code: "youzhengguonei" },
  { code: "dbkd", name: "德邦快递", shortName: "德邦", color: "bg-sky-700 text-white", aliyunCode: "DEPPON", kuaidi100Code: "debangwuliu" },
];

export const CARRIER_MAP: Record<CarrierCode, CarrierInfo> = CARRIERS.reduce(
  (acc, item) => {
    acc[item.code] = item;
    return acc;
  },
  {} as Record<CarrierCode, CarrierInfo>
);

export const STATUS_META: Record<
  ShipmentStatus,
  { label: string; badgeClass: string; dotClass: string }
> = {
  pickup: {
    label: "待取件",
    badgeClass: "bg-amber-100 text-amber-800 border-amber-200",
    dotClass: "bg-amber-500",
  },
  delivering: {
    label: "派送中",
    badgeClass: "bg-sky-100 text-sky-800 border-sky-200",
    dotClass: "bg-sky-500",
  },
  in_transit: {
    label: "运输中",
    badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
    dotClass: "bg-blue-500",
  },
  pending: {
    label: "待揽收",
    badgeClass: "bg-slate-100 text-slate-600 border-slate-200",
    dotClass: "bg-slate-400",
  },
  exception: {
    label: "异常/超时",
    badgeClass: "bg-rose-100 text-rose-700 border-rose-200",
    dotClass: "bg-rose-500",
  },
  delivered: {
    label: "已签收",
    badgeClass: "bg-emerald-100 text-emerald-700 border-emerald-200",
    dotClass: "bg-emerald-500",
  },
};

export function getCarrierInfo(code: string): CarrierInfo {
  return CARRIER_MAP[(code as CarrierCode) || "auto"] || CARRIER_MAP.auto;
}

const CARRIER_NAME_KEYWORDS: Array<{ code: CarrierCode; pattern: RegExp }> = [
  { code: "sf", pattern: /顺丰|SF/i },
  { code: "jd", pattern: /京东|JD/i },
  { code: "zto", pattern: /中通|ZTO/i },
  { code: "yto", pattern: /圆通|YTO/i },
  { code: "sto", pattern: /申通|STO/i },
  { code: "yd", pattern: /韵达|YUNDA/i },
  { code: "jt", pattern: /极兔|JT/i },
  { code: "ems", pattern: /EMS/i },
  { code: "postb", pattern: /邮政|中国邮政/i },
  { code: "dbkd", pattern: /德邦|DEPPON/i },
];

export function detectCarrierByNumber(trackingNo: string, contextText = ""): CarrierCode {
  const no = trackingNo.trim().toUpperCase();

  // Prefix rules (high confidence)
  if (/^SF\d{10,15}$/.test(no)) return "sf";
  if (/^(JD[A-Z0-9]{10,15})$/.test(no)) return "jd";
  if (/^YT\d{10,15}$/.test(no)) return "yto";
  if (/^JT\d{10,15}$/.test(no)) return "jt";
  if (/^DPK\d{10,15}$/.test(no)) return "dbkd";
  if (/^(EA|EB|EC|EE|EF|EG|EH|EJ|EK|EL|EM|EN|EP|EQ|ER|ES|ET|EU|EV|EW|EX|EY|EZ)\d{9}CN$/.test(no)) {
    return "ems";
  }

  // Context hint from pasted line (e.g. "中通 78123456789012")
  if (contextText) {
    for (const item of CARRIER_NAME_KEYWORDS) {
      if (item.pattern.test(contextText)) {
        return item.code;
      }
    }
  }

  // Numeric prefix heuristics for domestic carriers
  if (/^(73|75|78)\d{12}$/.test(no)) return "zto";
  if (/^(77)\d{11,13}$/.test(no)) return "sto";
  if (/^(31|43|46)\d{11,13}$/.test(no)) return "yd";
  if (/^(98|97|99|11|12)\d{11}$/.test(no)) return "postb";

  return "auto";
}

/**
 * Smart batch parser: handles lines, commas, semicolons, tabs (Excel), and noisy chat text.
 * Examples:
 *  - "SF1234567890123 机械键盘"
 *  - "顺丰 SF1234567890123 给老妈买的衣服"
 *  - "78123456789012, 猫粮"
 *  - "YT9876543210987\t手机壳"
 */
export function parseBatchText(
  rawText: string,
  existingTrackingNos: Set<string>,
  defaultPhoneLast4 = ""
): ParsedImportItem[] {
  const results: ParsedImportItem[] = [];
  const seenInBatch = new Set<string>();

  // Split by newlines first; if a line has multiple tracking numbers separated by comma/semicolon, handle them too
  const rawLines = rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  // Regex matching common Chinese domestic tracking numbers (8~22 chars, must contain at least 8 digits)
  const trackingRegex = /\b([A-Za-z]{0,4}\d{8,18}[A-Za-z0-9]{0,4})\b/g;

  let index = 0;

  for (const line of rawLines) {
    // Check if the line has multiple tracking numbers separated by commas/semicolons/spaces
    const matches = Array.from(line.matchAll(trackingRegex))
      .map((m) => m[1])
      .filter((token) => {
        const digits = token.replace(/\D/g, "");
        // Exclude pure phone numbers (11 digits starting with 1[3-9]) unless it has letters
        if (/^1[3-9]\d{9}$/.test(token)) return false;
        // Exclude dates like 20261229
        if (/^20\d{6}$/.test(token)) return false;
        return digits.length >= 8 && token.length >= 10 && token.length <= 24;
      });

    if (matches.length === 0) continue;

    if (matches.length === 1) {
      const trackingNo = matches[0].toUpperCase();
      // Extract phone last 4 if explicitly written like "尾号1234" or "后四位1234"
      const phoneHintMatch = line.match(/(?:尾号|后四位|手机后4位|后4位)[:：\s]*(\d{4})/);
      const phoneLast4 = phoneHintMatch ? phoneHintMatch[1] : defaultPhoneLast4;

      // Remove tracking number, carrier keywords, phone hint, and punctuation to get a clean remark
      let remark = line
        .replace(new RegExp(matches[0], "i"), " ")
        .replace(/(?:尾号|后四位|手机后4位|后4位)[:：\s]*\d{4}/g, " ")
        .replace(/(?:顺丰速运|顺丰|京东物流|京东|中通快递|中通|圆通速递|圆通|申通快递|申通|韵达快递|韵达|极兔速递|极兔|邮政EMS|中国邮政|邮政|德邦快递|德邦|快递单号|单号|运单号)/gi, " ")
        .replace(/^[\s,，;；:：\t\-—|]+|[\s,，;；:：\t\-—|]+$/g, "")
        .replace(/\s+/g, " ")
        .trim();

      // Avoid remark being too long if pasted from a giant chat paragraph
      if (remark.length > 40) {
        remark = remark.slice(0, 40) + "...";
      }

      const carrierCode = detectCarrierByNumber(trackingNo, line);
      const isDuplicate = existingTrackingNos.has(trackingNo) || seenInBatch.has(trackingNo);
      seenInBatch.add(trackingNo);

      results.push({
        id: `parsed-${index++}-${trackingNo}`,
        trackingNo,
        carrierCode,
        carrierName: getCarrierInfo(carrierCode).name,
        remark,
        phoneLast4: CARRIER_MAP[carrierCode].needsPhoneLast4 ? phoneLast4 : "",
        isDuplicate,
        rawLine: line,
      });
    } else {
      // Multiple tracking numbers in one line (e.g. comma/space separated)
      for (const match of matches) {
        const trackingNo = match.toUpperCase();
        const carrierCode = detectCarrierByNumber(trackingNo, line);
        const isDuplicate = existingTrackingNos.has(trackingNo) || seenInBatch.has(trackingNo);
        seenInBatch.add(trackingNo);

        results.push({
          id: `parsed-${index++}-${trackingNo}`,
          trackingNo,
          carrierCode,
          carrierName: getCarrierInfo(carrierCode).name,
          remark: "",
          phoneLast4: CARRIER_MAP[carrierCode].needsPhoneLast4 ? defaultPhoneLast4 : "",
          isDuplicate,
          rawLine: line,
        });
      }
    }
  }

  return results;
}

/**
 * Extract pickup code (取件码) from Chinese tracking description.
 */
export function extractPickupCode(description: string): string {
  const patterns = [
    /(?:取件码|提货码|取货码|凭码|密码)[为是：:\s]*([A-Za-z0-9]{1,4}[-—][A-Za-z0-9]{1,4}(?:[-—][A-Za-z0-9]{1,6})?)/,
    /(?:取件码|提货码|取货码|凭码|密码)[为是：:\s]*([A-Za-z0-9]{4,10})/,
    /【([A-Za-z0-9]{1,3}-\d{1,3}-\d{2,6})】/,
  ];
  for (const p of patterns) {
    const m = description.match(p);
    if (m && m[1]) return m[1];
  }
  return "";
}

/**
 * Extract courier phone number from Chinese tracking description.
 */
export function extractCourierPhone(description: string): string {
  const m = description.match(/(1[3-9]\d{9})/);
  return m ? m[1] : "";
}
