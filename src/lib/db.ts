import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import type {
  AppSettings,
  CarrierCode,
  Shipment,
  ShipmentCounts,
  ShipmentStatus,
  TrackingEvent,
} from "./types";
import { getCarrierInfo } from "./carriers";

const DATA_DIR = path.join(process.cwd(), "data");
const DB_PATH = path.join(DATA_DIR, "parcels.db");

let dbInstance: DatabaseSync | null = null;

export const DEFAULT_SETTINGS: AppSettings = {
  provider: "mock",
  aliyunAppCode: "",
  kuaidi100Customer: "",
  kuaidi100Key: "",
  defaultPhoneLast4: "",
  phonePresets: [
    { label: "本人", last4: "" },
    { label: "家人", last4: "" },
  ],
  staleHours: 48,
  autoRefreshMinutes: 30,
};

function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;

  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  const db = new DatabaseSync(DB_PATH);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");

  db.exec(`
    CREATE TABLE IF NOT EXISTS shipments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tracking_no TEXT NOT NULL UNIQUE,
      carrier_code TEXT NOT NULL DEFAULT 'auto',
      carrier_name TEXT NOT NULL DEFAULT '自动识别',
      phone_last4 TEXT NOT NULL DEFAULT '',
      remark TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending',
      pickup_code TEXT NOT NULL DEFAULT '',
      courier_phone TEXT NOT NULL DEFAULT '',
      latest_event TEXT NOT NULL DEFAULT '',
      latest_event_time TEXT NOT NULL DEFAULT '',
      last_synced_at TEXT NOT NULL DEFAULT '',
      is_archived INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS tracking_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      shipment_id INTEGER NOT NULL,
      event_time TEXT NOT NULL,
      description TEXT NOT NULL,
      location TEXT NOT NULL DEFAULT '',
      FOREIGN KEY (shipment_id) REFERENCES shipments(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_events_shipment_id ON tracking_events(shipment_id);

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  dbInstance = db;
  return db;
}

interface ShipmentRow {
  id: number;
  tracking_no: string;
  carrier_code: string;
  carrier_name: string;
  phone_last4: string;
  remark: string;
  status: string;
  pickup_code: string;
  courier_phone: string;
  latest_event: string;
  latest_event_time: string;
  last_synced_at: string;
  is_archived: number;
  created_at: string;
  updated_at: string;
}

function mapShipmentRow(row: ShipmentRow): Shipment {
  return {
    id: Number(row.id),
    trackingNo: row.tracking_no,
    carrierCode: (row.carrier_code || "auto") as CarrierCode,
    carrierName: row.carrier_name || getCarrierInfo(row.carrier_code).name,
    phoneLast4: row.phone_last4 || "",
    remark: row.remark || "",
    status: (row.status || "pending") as ShipmentStatus,
    pickupCode: row.pickup_code || "",
    courierPhone: row.courier_phone || "",
    latestEvent: row.latest_event || "",
    latestEventTime: row.latest_event_time || "",
    lastSyncedAt: row.last_synced_at || "",
    isArchived: Boolean(row.is_archived),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function listShipments(options?: {
  status?: string;
  search?: string;
  archived?: boolean;
}): { shipments: Shipment[]; counts: ShipmentCounts } {
  const db = getDb();

  // Compute counts across all records
  const countRows = db
    .prepare(
      `SELECT status, is_archived, COUNT(*) as cnt FROM shipments GROUP BY status, is_archived`
    )
    .all() as Array<{ status: string; is_archived: number; cnt: number }>;

  const counts: ShipmentCounts = {
    all: 0,
    pickup: 0,
    delivering: 0,
    in_transit: 0,
    pending: 0,
    exception: 0,
    delivered: 0,
    archived: 0,
  };

  for (const r of countRows) {
    const cnt = Number(r.cnt);
    if (r.is_archived) {
      counts.archived += cnt;
    } else {
      counts.all += cnt;
      if (r.status in counts) {
        counts[r.status as keyof Omit<ShipmentCounts, "all" | "archived">] += cnt;
      }
    }
  }

  const conditions: string[] = [];
  const params: Array<string | number> = [];

  if (options?.archived) {
    conditions.push("is_archived = 1");
  } else {
    conditions.push("is_archived = 0");
    if (options?.status && options.status !== "all") {
      conditions.push("status = ?");
      params.push(options.status);
    }
  }

  if (options?.search && options.search.trim()) {
    const like = `%${options.search.trim()}%`;
    conditions.push(
      "(tracking_no LIKE ? OR remark LIKE ? OR carrier_name LIKE ? OR pickup_code LIKE ? OR latest_event LIKE ?)"
    );
    params.push(like, like, like, like, like);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  // Priority ordering: pickup & exception first, then delivering, in_transit, pending, delivered last
  const rows = db
    .prepare(
      `SELECT * FROM shipments ${whereClause}
       ORDER BY
         CASE status
           WHEN 'pickup' THEN 1
           WHEN 'exception' THEN 2
           WHEN 'delivering' THEN 3
           WHEN 'in_transit' THEN 4
           WHEN 'pending' THEN 5
           WHEN 'delivered' THEN 6
           ELSE 7
         END ASC,
         COALESCE(NULLIF(latest_event_time, ''), created_at) DESC,
         id DESC`
    )
    .all(...params) as unknown as ShipmentRow[];

  return {
    shipments: rows.map(mapShipmentRow),
    counts,
  };
}

export function getShipmentById(id: number): Shipment | null {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM shipments WHERE id = ?")
    .get(id) as unknown as ShipmentRow | undefined;

  if (!row) return null;

  const eventRows = db
    .prepare(
      "SELECT id, shipment_id, event_time, description, location FROM tracking_events WHERE shipment_id = ? ORDER BY event_time DESC, id DESC"
    )
    .all(id) as unknown as Array<{
    id: number;
    shipment_id: number;
    event_time: string;
    description: string;
    location: string;
  }>;

  const shipment = mapShipmentRow(row);
  shipment.events = eventRows.map((e) => ({
    id: Number(e.id),
    shipmentId: Number(e.shipment_id),
    eventTime: e.event_time,
    description: e.description,
    location: e.location,
  }));

  return shipment;
}

export function getShipmentByTrackingNo(trackingNo: string): Shipment | null {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM shipments WHERE tracking_no = ?")
    .get(trackingNo.trim().toUpperCase()) as unknown as ShipmentRow | undefined;

  return row ? mapShipmentRow(row) : null;
}

export function createShipmentsBatch(
  items: Array<{
    trackingNo: string;
    carrierCode?: CarrierCode;
    remark?: string;
    phoneLast4?: string;
  }>
): { created: Shipment[]; skipped: string[] } {
  const db = getDb();
  const created: Shipment[] = [];
  const skipped: string[] = [];

  const insertStmt = db.prepare(`
    INSERT INTO shipments (tracking_no, carrier_code, carrier_name, phone_last4, remark)
    VALUES (?, ?, ?, ?, ?)
  `);

  for (const item of items) {
    const trackingNo = item.trackingNo.trim().toUpperCase();
    if (!trackingNo) continue;

    const existing = getShipmentByTrackingNo(trackingNo);
    if (existing) {
      skipped.push(trackingNo);
      continue;
    }

    const carrierInfo = getCarrierInfo(item.carrierCode || "auto");
    const result = insertStmt.run(
      trackingNo,
      carrierInfo.code,
      carrierInfo.name,
      (item.phoneLast4 || "").trim().slice(-4),
      (item.remark || "").trim()
    );

    const newShipment = getShipmentById(Number(result.lastInsertRowid));
    if (newShipment) {
      created.push(newShipment);
    }
  }

  return { created, skipped };
}

export function updateShipment(
  id: number,
  patch: Partial<{
    carrierCode: CarrierCode;
    remark: string;
    phoneLast4: string;
    status: ShipmentStatus;
    isArchived: boolean;
  }>
): Shipment | null {
  const db = getDb();
  const existing = getShipmentById(id);
  if (!existing) return null;

  const carrierCode = patch.carrierCode ?? existing.carrierCode;
  const carrierName = getCarrierInfo(carrierCode).name;
  const remark = patch.remark !== undefined ? patch.remark.trim() : existing.remark;
  const phoneLast4 =
    patch.phoneLast4 !== undefined ? patch.phoneLast4.trim().slice(-4) : existing.phoneLast4;
  const status = patch.status ?? existing.status;
  const isArchived = patch.isArchived !== undefined ? (patch.isArchived ? 1 : 0) : existing.isArchived ? 1 : 0;

  db.prepare(
    `UPDATE shipments
     SET carrier_code = ?, carrier_name = ?, remark = ?, phone_last4 = ?, status = ?, is_archived = ?, updated_at = datetime('now', 'localtime')
     WHERE id = ?`
  ).run(carrierCode, carrierName, remark, phoneLast4, status, isArchived, id);

  return getShipmentById(id);
}

export function saveTrackingResult(
  id: number,
  data: {
    carrierCode?: CarrierCode;
    carrierName?: string;
    status: ShipmentStatus;
    pickupCode: string;
    courierPhone: string;
    latestEvent: string;
    latestEventTime: string;
    events: TrackingEvent[];
  }
): Shipment | null {
  const db = getDb();
  const existing = getShipmentById(id);
  if (!existing) return null;

  const carrierCode = data.carrierCode && data.carrierCode !== "auto" ? data.carrierCode : existing.carrierCode;
  const carrierName = data.carrierName || getCarrierInfo(carrierCode).name;
  const nowStr = new Date().toISOString();

  db.prepare(
    `UPDATE shipments
     SET carrier_code = ?,
         carrier_name = ?,
         status = ?,
         pickup_code = ?,
         courier_phone = ?,
         latest_event = ?,
         latest_event_time = ?,
         last_synced_at = ?,
         updated_at = datetime('now', 'localtime')
     WHERE id = ?`
  ).run(
    carrierCode,
    carrierName,
    data.status,
    data.pickupCode,
    data.courierPhone,
    data.latestEvent,
    data.latestEventTime,
    nowStr,
    id
  );

  if (data.events.length > 0) {
    db.prepare("DELETE FROM tracking_events WHERE shipment_id = ?").run(id);
    const insertEvent = db.prepare(
      "INSERT INTO tracking_events (shipment_id, event_time, description, location) VALUES (?, ?, ?, ?)"
    );
    for (const ev of data.events) {
      insertEvent.run(id, ev.eventTime, ev.description, ev.location || "");
    }
  }

  return getShipmentById(id);
}

export function deleteShipment(id: number): boolean {
  const db = getDb();
  const res = db.prepare("DELETE FROM shipments WHERE id = ?").run(id);
  return Number(res.changes) > 0;
}

export function getSettings(): AppSettings {
  const db = getDb();
  const rows = db.prepare("SELECT key, value FROM settings").all() as unknown as Array<{
    key: string;
    value: string;
  }>;

  const map = new Map<string, string>();
  for (const r of rows) {
    map.set(r.key, r.value);
  }

  let phonePresets = DEFAULT_SETTINGS.phonePresets;
  if (map.has("phonePresets")) {
    try {
      const parsed = JSON.parse(map.get("phonePresets") || "[]");
      if (Array.isArray(parsed)) phonePresets = parsed;
    } catch {
      // ignore parse error
    }
  }

  return {
    provider: (map.get("provider") as AppSettings["provider"]) || DEFAULT_SETTINGS.provider,
    aliyunAppCode: map.get("aliyunAppCode") || "",
    kuaidi100Customer: map.get("kuaidi100Customer") || "",
    kuaidi100Key: map.get("kuaidi100Key") || "",
    defaultPhoneLast4: map.get("defaultPhoneLast4") || "",
    phonePresets,
    staleHours: Number(map.get("staleHours") || DEFAULT_SETTINGS.staleHours),
    autoRefreshMinutes: Number(
      map.get("autoRefreshMinutes") || DEFAULT_SETTINGS.autoRefreshMinutes
    ),
  };
}

export function saveSettings(patch: Partial<AppSettings>): AppSettings {
  const db = getDb();
  const current = getSettings();
  const next: AppSettings = {
    ...current,
    ...patch,
  };

  const upsert = db.prepare(
    "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  );

  upsert.run("provider", next.provider);
  upsert.run("aliyunAppCode", next.aliyunAppCode.trim());
  upsert.run("kuaidi100Customer", next.kuaidi100Customer.trim());
  upsert.run("kuaidi100Key", next.kuaidi100Key.trim());
  upsert.run("defaultPhoneLast4", next.defaultPhoneLast4.trim().slice(-4));
  upsert.run("phonePresets", JSON.stringify(next.phonePresets || []));
  upsert.run("staleHours", String(Math.max(12, Number(next.staleHours) || 48)));
  upsert.run(
    "autoRefreshMinutes",
    String(Math.max(5, Number(next.autoRefreshMinutes) || 30))
  );

  return getSettings();
}

export function getRawSetting(key: string): string | null {
  const db = getDb();
  const row = db
    .prepare("SELECT value FROM settings WHERE key = ?")
    .get(key) as { value: string } | undefined;
  return row ? row.value : null;
}

export function setRawSetting(key: string, value: string): void {
  const db = getDb();
  db.prepare(
    "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  ).run(key, value);
}
