// Data-access layer: every query is scoped by property_id (multi-tenant).

import { randomBytes, randomInt } from "node:crypto";
import { ensureDb, query, withTransaction } from "./db";
import { DEMO, demoRoomKey, slugify, starterFacts, starterMenu } from "./seed";
import { hashPassword } from "./password";
import { mapPropertyRow } from "./auth";
import { ORDER_FLOW, TICKET_STATUS_FLOW, formatStayDate } from "./format";
export { formatStayDate } from "./format";
import type { PoolClient } from "pg";
import type {
  AppState,
  AuthContext,
  CheckoutRecord,
  DeskRoom,
  DeskSnapshot,
  FolioEntry,
  GuestStay,
  MenuCategory,
  MenuItem,
  MenuRecord,
  Order,
  OrderItem,
  OrderStatus,
  Property,
  PublicRoomPayload,
  RoomRecord,
  RoomStatus,
  StaffMember,
  Ticket,
  TicketPriority,
  TicketStatus,
  TicketType,
  UserRole,
  Wakeup,
} from "./types";

// ---------------------------------------------------------------------------
// Row mappers + small helpers
// ---------------------------------------------------------------------------

function iso(value: unknown): string {
  return value instanceof Date ? value.toISOString() : String(value ?? "");
}

function dateOnly(value: unknown): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

function num(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export function mapRoom(row: Record<string, unknown>): RoomRecord {
  const status = String(row.status);
  return {
    id: String(row.id),
    number: String(row.number),
    roomType: String(row.room_type ?? "Room"),
    guestName: String(row.guest_name ?? ""),
    guests: Math.max(1, num(row.guests, 1)),
    status: (["vacant", "occupied", "checked_out"].includes(status) ? status : "vacant") as RoomStatus,
    accessKey: String(row.access_key ?? ""),
    checkIn: dateOnly(row.check_in),
    checkOut: dateOnly(row.check_out),
    stayStartedAt: row.stay_started_at ? iso(row.stay_started_at) : null,
  };
}

const MENU_CATEGORIES: MenuCategory[] = ["beverages", "snacks", "mains", "desserts"];

export function mapMenuRecord(row: Record<string, unknown>): MenuRecord {
  const category = String(row.category);
  return {
    id: String(row.id),
    itemKey: String(row.item_key),
    name: String(row.name),
    price: num(row.price),
    category: (MENU_CATEGORIES.includes(category as MenuCategory) ? category : "mains") as MenuCategory,
    veg: Boolean(row.veg),
    prepMins: Math.max(1, num(row.prep_mins, 15)),
    available: Boolean(row.available),
  };
}

export function toMenuItems(records: MenuRecord[]): MenuItem[] {
  return records
    .filter((r) => r.available)
    .map((r) => ({ id: r.itemKey, name: r.name, price: r.price, category: r.category, veg: r.veg, prepMins: r.prepMins }));
}

export function mapOrderRow(row: Record<string, unknown>): Order {
  let items: OrderItem[] = [];
  try {
    const raw = typeof row.items === "string" ? JSON.parse(row.items) : row.items;
    if (Array.isArray(raw)) items = raw as OrderItem[];
  } catch {
    items = [];
  }
  return {
    id: String(row.code),
    room: String(row.room_number),
    guestName: String(row.guest_name ?? ""),
    items,
    total: num(row.total),
    notes: row.notes ? String(row.notes) : undefined,
    staffNote: row.staff_note ? String(row.staff_note) : undefined,
    status: String(row.status) as OrderStatus,
    createdAt: iso(row.created_at),
    etaMins: num(row.eta_mins, 25),
    languageCode: row.language_code ? String(row.language_code) : undefined,
  };
}

export function mapTicketRow(row: Record<string, unknown>): Ticket {
  return {
    id: String(row.code),
    type: String(row.type) as TicketType,
    room: String(row.room_number),
    guestName: String(row.guest_name ?? ""),
    title: String(row.title),
    details: String(row.details ?? ""),
    staffNote: row.staff_note ? String(row.staff_note) : undefined,
    status: String(row.status) as TicketStatus,
    priority: String(row.priority) as TicketPriority,
    createdAt: iso(row.created_at),
    languageCode: row.language_code ? String(row.language_code) : undefined,
  };
}

function mapFolioRow(row: Record<string, unknown>): FolioEntry {
  return {
    id: String(row.id),
    label: String(row.label),
    amount: num(row.amount),
    category: String(row.category) as FolioEntry["category"],
    at: iso(row.created_at),
  };
}

function mapCheckoutRow(row: Record<string, unknown>): CheckoutRecord {
  return {
    room: String(row.room_number),
    guestName: String(row.guest_name ?? ""),
    at: iso(row.created_at),
    total: num(row.total),
  };
}

function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

function addDaysISO(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function newAccessKey(): string {
  return `k_${randomBytes(9).toString("base64url")}`;
}

// ---------------------------------------------------------------------------
// Properties
// ---------------------------------------------------------------------------

export async function getPropertyBySlug(slug: string): Promise<Property | null> {
  await ensureDb();
  const res = await query("select * from properties where slug = $1", [slug]);
  return res.rows[0] ? mapPropertyRow(res.rows[0]) : null;
}

export async function getPropertyById(id: string): Promise<Property | null> {
  await ensureDb();
  const res = await query("select * from properties where id = $1", [id]);
  return res.rows[0] ? mapPropertyRow(res.rows[0]) : null;
}

export async function getPropertyByApiKey(key: string): Promise<Property | null> {
  await ensureDb();
  if (!key) return null;
  const res = await query("select * from properties where api_key = $1", [key]);
  return res.rows[0] ? mapPropertyRow(res.rows[0]) : null;
}

export type PropertyPatch = Partial<
  Pick<
    Property,
    "name" | "location" | "phone" | "email" | "wifiNetwork" | "wifiPassword" | "checkinTime" | "checkoutTime" | "facts" | "webhookUrl" | "onboarded"
  >
>;

const PROPERTY_COLUMNS: Array<[keyof PropertyPatch, string]> = [
  ["name", "name"],
  ["location", "location"],
  ["phone", "phone"],
  ["email", "email"],
  ["wifiNetwork", "wifi_network"],
  ["wifiPassword", "wifi_password"],
  ["checkinTime", "checkin_time"],
  ["checkoutTime", "checkout_time"],
  ["facts", "facts"],
  ["webhookUrl", "webhook_url"],
  ["onboarded", "onboarded"],
];

export async function updateProperty(id: string, patch: PropertyPatch): Promise<Property | null> {
  await ensureDb();
  const sets: string[] = [];
  const values: unknown[] = [];
  for (const [key, column] of PROPERTY_COLUMNS) {
    if (patch[key] !== undefined) {
      values.push(patch[key]);
      sets.push(`${column} = $${values.length}`);
    }
  }
  if (sets.length === 0) return getPropertyById(id);
  values.push(id);
  const res = await query(`update properties set ${sets.join(", ")} where id = $${values.length} returning *`, values);
  return res.rows[0] ? mapPropertyRow(res.rows[0]) : null;
}

export async function regenerateApiKey(propertyId: string): Promise<string> {
  await ensureDb();
  const key = `ak_${randomBytes(18).toString("hex")}`;
  await query("update properties set api_key = $1 where id = $2", [key, propertyId]);
  return key;
}

export async function createPropertyWithOwner(input: {
  hotelName: string;
  location: string;
  ownerName: string;
  email: string;
  password: string;
}): Promise<AuthContext> {
  await ensureDb();
  return withTransaction(async (client) => {
    const base = slugify(input.hotelName);
    let slug = base;
    let n = 1;
    // eslint-disable-next-line no-await-in-loop
    while (((await client.query("select 1 from properties where slug = $1", [slug])).rowCount ?? 0) > 0) {
      n += 1;
      slug = `${base}-${n}`;
    }
    const email = input.email.trim().toLowerCase();
    const apiKey = `ak_${randomBytes(18).toString("hex")}`;
    const propRes = await client.query(
      `insert into properties (slug, name, location, email, facts, api_key) values ($1,$2,$3,$4,$5,$6) returning *`,
      [slug, input.hotelName.trim(), input.location.trim(), email, starterFacts(), apiKey],
    );
    const property = mapPropertyRow(propRes.rows[0]);

    const userRes = await client.query(
      `insert into users (property_id, email, name, password_hash, role) values ($1,$2,$3,$4,'owner') returning id, email, name, role`,
      [property.id, email, input.ownerName.trim(), hashPassword(input.password)],
    );

    for (const item of starterMenu()) {
      // eslint-disable-next-line no-await-in-loop
      await client.query(
        `insert into menu_items (property_id, item_key, name, price, category, veg, prep_mins, available) values ($1,$2,$3,$4,$5,$6,$7,true)`,
        [property.id, item.id, item.name, item.price, item.category, item.veg, item.prepMins],
      );
    }

    return {
      user: {
        id: String(userRes.rows[0].id),
        propertyId: property.id,
        email: String(userRes.rows[0].email),
        name: String(userRes.rows[0].name),
        role: "owner" as UserRole,
      },
      property,
    };
  });
}

// ---------------------------------------------------------------------------
// Staff accounts
// ---------------------------------------------------------------------------

export async function listStaff(propertyId: string): Promise<StaffMember[]> {
  await ensureDb();
  const res = await query("select id, name, email, role, created_at from users where property_id = $1 order by created_at asc", [propertyId]);
  return res.rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    email: String(r.email),
    role: String(r.role) as UserRole,
    createdAt: iso(r.created_at),
  }));
}

export async function createStaff(
  propertyId: string,
  input: { name: string; email: string; password: string },
): Promise<{ ok: true; user: StaffMember } | { ok: false; error: string }> {
  await ensureDb();
  try {
    const res = await query(
      `insert into users (property_id, email, name, password_hash, role) values ($1,$2,$3,$4,'staff') returning id, name, email, role, created_at`,
      [propertyId, input.email.trim().toLowerCase(), input.name.trim(), hashPassword(input.password)],
    );
    const r = res.rows[0];
    return { ok: true, user: { id: String(r.id), name: String(r.name), email: String(r.email), role: "staff", createdAt: iso(r.created_at) } };
  } catch (err) {
    const code = (err as { code?: string }).code;
    if (code === "23505") return { ok: false, error: "An account with this email already exists." };
    throw err;
  }
}

export async function deleteStaff(propertyId: string, userId: string): Promise<boolean> {
  await ensureDb();
  const res = await query("delete from users where id = $1 and property_id = $2 and role <> 'owner'", [userId, propertyId]);
  return (res.rowCount ?? 0) > 0;
}

export async function findUserIdByEmail(email: string): Promise<string | null> {
  await ensureDb();
  const res = await query("select id from users where lower(email) = lower($1)", [email]);
  return res.rows[0] ? String(res.rows[0].id) : null;
}

// ---------------------------------------------------------------------------
// Rooms
// ---------------------------------------------------------------------------

export async function listRooms(propertyId: string): Promise<RoomRecord[]> {
  await ensureDb();
  const res = await query("select * from rooms where property_id = $1 order by length(number), number", [propertyId]);
  return res.rows.map(mapRoom);
}

export async function getRoom(propertyId: string, number: string): Promise<RoomRecord | null> {
  await ensureDb();
  const res = await query("select * from rooms where property_id = $1 and number = $2", [propertyId, number.trim()]);
  return res.rows[0] ? mapRoom(res.rows[0]) : null;
}

export async function addRoom(
  propertyId: string,
  input: { number: string; roomType?: string; guestName?: string; guests?: number },
): Promise<RoomRecord | null> {
  await ensureDb();
  const number = input.number.trim();
  if (!number) return null;
  const guest = (input.guestName ?? "").trim();
  const occupied = guest.length > 0;
  const checkIn = occupied ? todayISO() : null;
  const checkOut = occupied ? addDaysISO(todayISO(), 2) : null;
  const res = await query(
    `insert into rooms (property_id, number, room_type, guest_name, guests, status, access_key, check_in, check_out, stay_started_at)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9, case when $6 = 'occupied' then now() else null end)
     on conflict (property_id, number) do nothing
     returning *`,
    [propertyId, number, (input.roomType ?? "").trim() || "Room", guest, Math.max(1, Math.min(20, Math.round(input.guests ?? 1))), occupied ? "occupied" : "vacant", newAccessKey(), checkIn, checkOut],
  );
  return res.rows[0] ? mapRoom(res.rows[0]) : null;
}

export async function addRoomsBulk(propertyId: string, numbers: string[], roomType?: string): Promise<number> {
  await ensureDb();
  let added = 0;
  for (const raw of numbers) {
    const number = raw.trim();
    if (!number) continue;
    // eslint-disable-next-line no-await-in-loop
    const room = await addRoom(propertyId, { number, roomType });
    if (room) added += 1;
  }
  return added;
}

export async function updateRoomFields(
  propertyId: string,
  roomId: string,
  patch: { roomType?: string; guestName?: string; guests?: number },
): Promise<RoomRecord | null> {
  await ensureDb();
  const sets: string[] = [];
  const values: unknown[] = [];
  if (patch.roomType !== undefined) {
    values.push(patch.roomType.trim() || "Room");
    sets.push(`room_type = $${values.length}`);
  }
  if (patch.guestName !== undefined) {
    values.push(patch.guestName.trim());
    sets.push(`guest_name = $${values.length}`);
  }
  if (patch.guests !== undefined) {
    values.push(Math.max(1, Math.min(20, Math.round(patch.guests))));
    sets.push(`guests = $${values.length}`);
  }
  if (sets.length === 0) {
    const res = await query("select * from rooms where property_id = $1 and id = $2", [propertyId, roomId]);
    return res.rows[0] ? mapRoom(res.rows[0]) : null;
  }
  values.push(propertyId, roomId);
  const res = await query(
    `update rooms set ${sets.join(", ")} where property_id = $${values.length - 1} and id = $${values.length} returning *`,
    values,
  );
  return res.rows[0] ? mapRoom(res.rows[0]) : null;
}

export async function deleteRoom(propertyId: string, roomId: string): Promise<boolean> {
  await ensureDb();
  const res = await query("delete from rooms where property_id = $1 and id = $2", [propertyId, roomId]);
  return (res.rowCount ?? 0) > 0;
}

export async function rotateRoomKey(propertyId: string, roomId: string): Promise<RoomRecord | null> {
  await ensureDb();
  const res = await query("update rooms set access_key = $1 where property_id = $2 and id = $3 returning *", [newAccessKey(), propertyId, roomId]);
  return res.rows[0] ? mapRoom(res.rows[0]) : null;
}

/** Check-in (admin UI or PMS API): creates/updates the room and starts a fresh folio. */
export async function checkInRoom(
  propertyId: string,
  number: string,
  input: { guestName: string; guests?: number; roomType?: string; checkIn?: string | null; checkOut?: string | null },
): Promise<RoomRecord | null> {
  await ensureDb();
  const roomNumber = number.trim();
  const guest = input.guestName.trim();
  if (!roomNumber || !guest) return null;
  const checkIn = input.checkIn || todayISO();
  const checkOut = input.checkOut || addDaysISO(checkIn, 2);
  const guests = Math.max(1, Math.min(20, Math.round(input.guests ?? 1)));

  return withTransaction(async (client) => {
    const existing = await client.query("select * from rooms where property_id = $1 and number = $2", [propertyId, roomNumber]);
    let res;
    if (existing.rows[0]) {
      res = await client.query(
        `update rooms set guest_name = $1, guests = $2, room_type = coalesce(nullif($3, ''), room_type), status = 'occupied',
           check_in = $4, check_out = $5, stay_started_at = now() where property_id = $6 and id = $7 returning *`,
        [guest, guests, (input.roomType ?? "").trim(), checkIn, checkOut, propertyId, existing.rows[0].id],
      );
    } else {
      res = await client.query(
        `insert into rooms (property_id, number, room_type, guest_name, guests, status, access_key, check_in, check_out, stay_started_at)
         values ($1,$2,$3,$4,$5,'occupied',$6,$7,$8,now()) returning *`,
        [propertyId, roomNumber, (input.roomType ?? "").trim() || "Room", guest, guests, newAccessKey(), checkIn, checkOut],
      );
    }
    // Fresh folio for the new stay; old orders/tickets stay as history for the desk.
    await client.query("delete from folio_entries where property_id = $1 and room_number = $2", [propertyId, roomNumber]);
    return mapRoom(res.rows[0]);
  });
}

/** Marks a room checked out (after the folio is settled) and records the checkout. */
export async function completeCheckout(
  propertyId: string,
  number: string,
): Promise<{ room: RoomRecord; total: number; already: boolean } | null> {
  await ensureDb();
  return withTransaction(async (client) => {
    const roomRes = await client.query("select * from rooms where property_id = $1 and number = $2 for update", [propertyId, number.trim()]);
    const row = roomRes.rows[0];
    if (!row) return null;
    const room = mapRoom(row);
    const totalRes = await client.query("select coalesce(sum(amount), 0) as total from folio_entries where property_id = $1 and room_number = $2", [propertyId, room.number]);
    const total = num(totalRes.rows[0]?.total);
    if (room.status === "checked_out") {
      return { room, total, already: true };
    }
    const upd = await client.query("update rooms set status = 'checked_out' where id = $1 returning *", [room.id]);
    await client.query("insert into checkouts (property_id, room_number, guest_name, total) values ($1,$2,$3,$4)", [propertyId, room.number, room.guestName, total]);
    return { room: mapRoom(upd.rows[0]), total, already: false };
  });
}

export async function getFirstOccupiedRoom(propertyId: string): Promise<RoomRecord | null> {
  await ensureDb();
  const res = await query(
    "select * from rooms where property_id = $1 and status = 'occupied' order by length(number), number limit 1",
    [propertyId],
  );
  return res.rows[0] ? mapRoom(res.rows[0]) : null;
}

export type GuestRoomResolution =
  | { status: "ok"; property: Property; room: RoomRecord }
  | { status: "vacant"; property: Property; room: RoomRecord }
  | { status: "invalid" };

export async function resolveGuestRoom(slug: string, roomNumber: string, key: string | null | undefined): Promise<GuestRoomResolution> {
  await ensureDb();
  const property = await getPropertyBySlug(slug);
  if (!property) return { status: "invalid" };
  const room = await getRoom(property.id, roomNumber);
  if (!room || !key || room.accessKey !== key) return { status: "invalid" };
  if (room.status === "vacant") return { status: "vacant", property, room };
  return { status: "ok", property, room };
}

// ---------------------------------------------------------------------------
// Menu
// ---------------------------------------------------------------------------

export async function listMenu(propertyId: string, opts?: { availableOnly?: boolean }): Promise<MenuRecord[]> {
  await ensureDb();
  const res = await query(
    `select * from menu_items where property_id = $1 ${opts?.availableOnly ? "and available = true" : ""} order by case category when 'beverages' then 1 when 'snacks' then 2 when 'mains' then 3 else 4 end, name`,
    [propertyId],
  );
  return res.rows.map(mapMenuRecord);
}

export async function createMenuItem(
  propertyId: string,
  input: { name: string; price: number; category: string; veg?: boolean; prepMins?: number; itemKey?: string },
): Promise<{ ok: true; item: MenuRecord } | { ok: false; error: string }> {
  await ensureDb();
  const name = input.name.trim();
  if (!name) return { ok: false, error: "Name is required." };
  const category = MENU_CATEGORIES.includes(input.category as MenuCategory) ? (input.category as MenuCategory) : "mains";
  const price = Number(input.price);
  if (!Number.isFinite(price) || price < 0) return { ok: false, error: "Enter a valid price." };
  const baseKey = slugify(input.itemKey || name).replace(/-/g, "-") || `item-${Date.now()}`;
  let key = baseKey;
  const existing = await query("select item_key from menu_items where property_id = $1", [propertyId]);
  const keys = new Set(existing.rows.map((r) => String(r.item_key)));
  let n = 2;
  while (keys.has(key)) {
    key = `${baseKey}-${n}`;
    n += 1;
  }
  const res = await query(
    `insert into menu_items (property_id, item_key, name, price, category, veg, prep_mins, available) values ($1,$2,$3,$4,$5,$6,$7,true) returning *`,
    [propertyId, key, name, price, category, input.veg ?? true, Math.max(1, Math.min(180, Math.round(Number(input.prepMins) || 15)))],
  );
  return { ok: true, item: mapMenuRecord(res.rows[0]) };
}

export async function updateMenuItem(
  propertyId: string,
  id: string,
  patch: { name?: string; price?: number; category?: string; veg?: boolean; prepMins?: number; available?: boolean },
): Promise<{ ok: true; item: MenuRecord } | { ok: false; error: string }> {
  await ensureDb();
  const sets: string[] = [];
  const values: unknown[] = [];
  if (patch.name !== undefined) {
    const name = patch.name.trim();
    if (!name) return { ok: false, error: "Name is required." };
    values.push(name);
    sets.push(`name = $${values.length}`);
  }
  if (patch.price !== undefined) {
    const price = Number(patch.price);
    if (!Number.isFinite(price) || price < 0) return { ok: false, error: "Enter a valid price." };
    values.push(price);
    sets.push(`price = $${values.length}`);
  }
  if (patch.category !== undefined) {
    const cat = MENU_CATEGORIES.includes(patch.category as MenuCategory) ? patch.category : "mains";
    values.push(cat);
    sets.push(`category = $${values.length}`);
  }
  if (patch.veg !== undefined) {
    values.push(Boolean(patch.veg));
    sets.push(`veg = $${values.length}`);
  }
  if (patch.prepMins !== undefined) {
    values.push(Math.max(1, Math.min(180, Math.round(Number(patch.prepMins) || 15))));
    sets.push(`prep_mins = $${values.length}`);
  }
  if (patch.available !== undefined) {
    values.push(Boolean(patch.available));
    sets.push(`available = $${values.length}`);
  }
  if (sets.length === 0) {
    const current = await query("select * from menu_items where property_id = $1 and id = $2", [propertyId, id]);
    return current.rows[0] ? { ok: true, item: mapMenuRecord(current.rows[0]) } : { ok: false, error: "Item not found." };
  }
  values.push(propertyId, id);
  const res = await query(
    `update menu_items set ${sets.join(", ")} where property_id = $${values.length - 1} and id = $${values.length} returning *`,
    values,
  );
  return res.rows[0] ? { ok: true, item: mapMenuRecord(res.rows[0]) } : { ok: false, error: "Item not found." };
}

export async function deleteMenuItem(propertyId: string, id: string): Promise<boolean> {
  await ensureDb();
  const res = await query("delete from menu_items where property_id = $1 and id = $2", [propertyId, id]);
  return (res.rowCount ?? 0) > 0;
}

// ---------------------------------------------------------------------------
// Folio
// ---------------------------------------------------------------------------

export async function listFolio(propertyId: string, roomNumber: string): Promise<FolioEntry[]> {
  await ensureDb();
  const res = await query("select * from folio_entries where property_id = $1 and room_number = $2 order by created_at asc", [propertyId, roomNumber]);
  return res.rows.map(mapFolioRow);
}

export async function addFolioEntry(
  propertyId: string,
  roomNumber: string,
  input: { label: string; amount: number; category?: string },
): Promise<FolioEntry> {
  await ensureDb();
  const res = await query(
    "insert into folio_entries (property_id, room_number, label, amount, category) values ($1,$2,$3,$4,$5) returning *",
    [propertyId, roomNumber, input.label, input.amount, input.category ?? "other"],
  );
  return mapFolioRow(res.rows[0]);
}

export async function getFolioTotal(propertyId: string, roomNumber: string): Promise<number> {
  await ensureDb();
  const res = await query("select coalesce(sum(amount), 0) as total from folio_entries where property_id = $1 and room_number = $2", [propertyId, roomNumber]);
  return num(res.rows[0]?.total);
}

// ---------------------------------------------------------------------------
// Orders / tickets / wake-ups
// ---------------------------------------------------------------------------

async function nextCode(propertyId: string, table: "orders" | "tickets", prefix: string): Promise<string> {
  const res = await query(`select code from ${table} where property_id = $1`, [propertyId]);
  const used = new Set(res.rows.map((r) => String(r.code)));
  for (let i = 0; i < 60; i++) {
    const candidate = `${prefix}-${randomInt(1000, 10000)}`;
    if (!used.has(candidate)) return candidate;
  }
  return `${prefix}-${Date.now().toString().slice(-6)}`;
}

export async function createOrder(
  propertyId: string,
  input: {
    room: string;
    guestName: string;
    items: OrderItem[];
    total: number;
    notes?: string;
    staffNote?: string;
    etaMins: number;
    languageCode?: string;
  },
): Promise<Order> {
  await ensureDb();
  const code = await nextCode(propertyId, "orders", "ORD");
  const res = await query(
    `insert into orders (property_id, code, room_number, guest_name, items, total, notes, staff_note, status, eta_mins, language_code)
     values ($1,$2,$3,$4,$5::jsonb,$6,$7,$8,'placed',$9,$10) returning *`,
    [
      propertyId,
      code,
      input.room,
      input.guestName,
      JSON.stringify(input.items),
      input.total,
      input.notes ?? null,
      input.staffNote ?? null,
      input.etaMins,
      input.languageCode ?? null,
    ],
  );
  return mapOrderRow(res.rows[0]);
}

export async function updateOrderStatus(propertyId: string, code: string, status: string): Promise<boolean> {
  await ensureDb();
  if (!ORDER_FLOW.includes(status as OrderStatus)) return false;
  const res = await query("update orders set status = $1 where property_id = $2 and code = $3", [status, propertyId, code]);
  return (res.rowCount ?? 0) > 0;
}

export async function createTicket(
  propertyId: string,
  input: {
    type: TicketType;
    room: string;
    guestName: string;
    title: string;
    details: string;
    staffNote?: string;
    priority?: TicketPriority;
    status?: TicketStatus;
    languageCode?: string;
  },
): Promise<Ticket> {
  await ensureDb();
  const code = await nextCode(propertyId, "tickets", "REQ");
  const res = await query(
    `insert into tickets (property_id, code, type, room_number, guest_name, title, details, staff_note, status, priority, language_code)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning *`,
    [
      propertyId,
      code,
      input.type,
      input.room,
      input.guestName,
      input.title,
      input.details,
      input.staffNote ?? null,
      input.status ?? "open",
      input.priority ?? "normal",
      input.languageCode ?? null,
    ],
  );
  return mapTicketRow(res.rows[0]);
}

export async function updateTicketStatus(propertyId: string, code: string, status: string): Promise<boolean> {
  await ensureDb();
  if (!TICKET_STATUS_FLOW.includes(status as TicketStatus)) return false;
  const res = await query("update tickets set status = $1 where property_id = $2 and code = $3", [status, propertyId, code]);
  return (res.rowCount ?? 0) > 0;
}

export async function createWakeup(propertyId: string, room: string, time: string): Promise<Wakeup> {
  await ensureDb();
  const res = await query("insert into wakeups (property_id, room_number, time) values ($1,$2,$3) returning *", [propertyId, room, time]);
  return { id: String(res.rows[0].id), room: String(res.rows[0].room_number), time: String(res.rows[0].time), createdAt: iso(res.rows[0].created_at) };
}

// ---------------------------------------------------------------------------
// Snapshots for the guest portal + desk dashboard
// ---------------------------------------------------------------------------

async function loadRooms(client: Pick<PoolClient, "query"> | null, propertyId: string): Promise<RoomRecord[]> {
  const res = client
    ? await client.query("select * from rooms where property_id = $1 order by length(number), number", [propertyId])
    : await query("select * from rooms where property_id = $1 order by length(number), number", [propertyId]);
  return res.rows.map(mapRoom);
}

export function buildGuestStay(property: Property, room: RoomRecord): GuestStay {
  return {
    propertyName: property.name,
    location: property.location,
    phone: property.phone,
    email: property.email,
    roomNumber: room.number,
    roomType: room.roomType,
    guestName: room.guestName || "Guest",
    guests: room.guests,
    checkIn: formatStayDate(room.checkIn),
    checkOut: formatStayDate(room.checkOut),
    checkoutTime: property.checkoutTime,
  };
}

/** Everything the guest's tablet should see: only this room's current stay. */
export async function buildGuestState(propertyId: string, room: RoomRecord): Promise<AppState> {
  await ensureDb();
  const since = room.stayStartedAt;
  const [folio, ordersRes, ticketsRes, wakeRes, checkoutRes] = await Promise.all([
    listFolio(propertyId, room.number),
    query(
      "select * from orders where property_id = $1 and room_number = $2 and ($3::timestamptz is null or created_at >= $3) order by created_at desc limit 30",
      [propertyId, room.number, since],
    ),
    query(
      "select * from tickets where property_id = $1 and room_number = $2 and ($3::timestamptz is null or created_at >= $3) order by created_at desc limit 40",
      [propertyId, room.number, since],
    ),
    query("select * from wakeups where property_id = $1 and room_number = $2 order by created_at desc limit 10", [propertyId, room.number]),
    query(
      "select * from checkouts where property_id = $1 and room_number = $2 and ($3::timestamptz is null or created_at >= $3) order by created_at desc limit 5",
      [propertyId, room.number, since],
    ),
  ]);
  return {
    version: 1,
    folios: { [room.number]: folio },
    checkedOut: room.status === "checked_out" ? [room.number] : [],
    orders: ordersRes.rows.map(mapOrderRow),
    tickets: ticketsRes.rows.map(mapTicketRow),
    wakeups: wakeRes.rows.map((r) => ({ id: String(r.id), room: String(r.room_number), time: String(r.time), createdAt: iso(r.created_at) })),
    checkouts: checkoutRes.rows.map(mapCheckoutRow),
  };
}

export async function buildPublicRoomPayload(property: Property, room: RoomRecord): Promise<PublicRoomPayload> {
  return {
    ok: true,
    state: await buildGuestState(property.id, room),
    roomStatus: room.status,
    stay: buildGuestStay(property, room),
    serverTime: new Date().toISOString(),
  };
}

/** Everything the front desk / admin overview shows for a property. */
export async function buildDeskState(propertyId: string): Promise<{ state: AppState; rooms: DeskRoom[] }> {
  await ensureDb();
  const [rooms, folioRes, ordersRes, ticketsRes, wakeRes, checkoutRes] = await Promise.all([
    listRooms(propertyId),
    query("select * from folio_entries where property_id = $1 order by created_at asc", [propertyId]),
    query("select * from orders where property_id = $1 order by created_at desc limit 150", [propertyId]),
    query("select * from tickets where property_id = $1 order by created_at desc limit 250", [propertyId]),
    query("select * from wakeups where property_id = $1 order by created_at desc limit 50", [propertyId]),
    query("select * from checkouts where property_id = $1 order by created_at desc limit 50", [propertyId]),
  ]);

  const folios: Record<string, FolioEntry[]> = {};
  for (const room of rooms) folios[room.number] = [];
  for (const row of folioRes.rows) {
    const room = String(row.room_number);
    (folios[room] ??= []).push(mapFolioRow(row));
  }

  const state: AppState = {
    version: 1,
    folios,
    checkedOut: rooms.filter((r) => r.status === "checked_out").map((r) => r.number),
    orders: ordersRes.rows.map(mapOrderRow),
    tickets: ticketsRes.rows.map(mapTicketRow),
    wakeups: wakeRes.rows.map((r) => ({ id: String(r.id), room: String(r.room_number), time: String(r.time), createdAt: iso(r.created_at) })),
    checkouts: checkoutRes.rows.map(mapCheckoutRow),
  };

  const deskRooms: DeskRoom[] = rooms.map((r) => ({
    number: r.number,
    type: r.roomType,
    guestName: r.guestName || "—",
    checkIn: formatStayDate(r.checkIn),
    checkOut: formatStayDate(r.checkOut),
    status: r.status,
  }));

  return { state, rooms: deskRooms };
}

export async function buildDeskSnapshot(auth: AuthContext): Promise<DeskSnapshot> {
  const { state, rooms } = await buildDeskState(auth.user.propertyId);
  const firstGuest = await query(
    "select number, access_key from rooms where property_id = $1 and status = 'occupied' order by length(number), number limit 1",
    [auth.user.propertyId],
  );
  const guestHref = firstGuest.rows[0]
    ? `/r/${auth.property.slug}/${String(firstGuest.rows[0].number)}?k=${String(firstGuest.rows[0].access_key)}`
    : null;
  return {
    property: { name: auth.property.name, slug: auth.property.slug, location: auth.property.location },
    rooms,
    user: { name: auth.user.name, email: auth.user.email, role: auth.user.role },
    state,
    guestHref,
  };
}

/** Used by the landing page to link to the demo room without hardcoding keys. */
export async function getDemoRoomLink(): Promise<{ href: string; roomNumber: string }> {
  await ensureDb();
  const property = await getPropertyBySlug(DEMO.slug);
  if (!property) return { href: `/r/${DEMO.slug}/204?k=${demoRoomKey("204")}`, roomNumber: "204" };
  const room = (await getRoom(property.id, "204")) ?? (await getFirstOccupiedRoom(property.id));
  if (!room) return { href: `/r/${DEMO.slug}/204?k=${demoRoomKey("204")}`, roomNumber: "204" };
  return { href: `/r/${property.slug}/${room.number}?k=${room.accessKey}`, roomNumber: room.number };
}

export async function ensureDemoAccount(): Promise<string | null> {
  await ensureDb();
  return findUserIdByEmail(DEMO.ownerEmail);
}
