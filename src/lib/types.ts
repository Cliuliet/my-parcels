export type CarrierCode =
  | "auto"
  | "sf"
  | "zto"
  | "yto"
  | "sto"
  | "yd"
  | "jd"
  | "jt"
  | "ems"
  | "postb"
  | "dbkd";

export type ShipmentStatus =
  | "pending"
  | "in_transit"
  | "delivering"
  | "pickup"
  | "delivered"
  | "exception";

export interface TrackingEvent {
  id?: number;
  shipmentId?: number;
  eventTime: string;
  description: string;
  location: string;
}

export interface Shipment {
  id: number;
  trackingNo: string;
  carrierCode: CarrierCode;
  carrierName: string;
  phoneLast4: string;
  remark: string;
  status: ShipmentStatus;
  pickupCode: string;
  courierPhone: string;
  latestEvent: string;
  latestEventTime: string;
  lastSyncedAt: string;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
  events?: TrackingEvent[];
}

export interface ShipmentCounts {
  all: number;
  pickup: number;
  delivering: number;
  in_transit: number;
  pending: number;
  exception: number;
  delivered: number;
  archived: number;
}

export interface ParsedImportItem {
  id: string;
  trackingNo: string;
  carrierCode: CarrierCode;
  carrierName: string;
  remark: string;
  phoneLast4: string;
  isDuplicate: boolean;
  rawLine: string;
}

export type ProviderType = "mock" | "aliyun" | "kuaidi100";

export interface SavedPhonePreset {
  label: string;
  last4: string;
}

export interface AppSettings {
  provider: ProviderType;
  aliyunAppCode: string;
  kuaidi100Customer: string;
  kuaidi100Key: string;
  defaultPhoneLast4: string;
  phonePresets: SavedPhonePreset[];
  staleHours: number;
  autoRefreshMinutes: number;
}
