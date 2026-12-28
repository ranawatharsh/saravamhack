// Schema bootstrap + demo property seed.
// initAndSeed(pool) is idempotent and safe to race across serverless instances
// (guarded by a Postgres advisory lock).

import type pg from "pg";
import { MENU } from "./hotel";
import { hashPassword } from "./password";
import type { MenuCategory, MenuItem } from "./types";

export const SCHEMA_SQL = `
create table if not exists properties (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  location text not null default '',
  phone text not null default '',
  email text not null default '',
  wifi_network text not null default '',
  wifi_password text not null default '',
  checkin_time text not null default '2:00 PM',
  checkout_time text not null default '11:00 AM',
  facts text not null default '',
  api_key text not null unique,
  webhook_url text not null default '',
  onboarded boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id) on delete cascade,
  email text not null unique,
  name text not null,
  password_hash text not null,
  role text not null default 'staff' check (role in ('owner', 'staff')),
  created_at timestamptz not null default now()
);

create table if not exists sessions (
  token_hash text primary key,
  user_id uuid not null references users(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists rooms (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id) on delete cascade,
  number text not null,
  room_type text not null default 'Room',
  guest_name text not null default '',
  guests int not null default 1,
  status text not null default 'vacant' check (status in ('vacant', 'occupied', 'checked_out')),
  access_key text not null,
  check_in date,
  check_out date,
  stay_started_at timestamptz,
  created_at timestamptz not null default now(),
  unique (property_id, number)
);

create table if not exists menu_items (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id) on delete cascade,
  item_key text not null,
  name text not null,
  price numeric(10, 2) not null default 0,
  category text not null default 'mains',
  veg boolean not null default true,
  prep_mins int not null default 15,
  available boolean not null default true,
  created_at timestamptz not null default now(),
  unique (property_id, item_key)
);

create table if not exists folio_entries (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id) on delete cascade,
  room_number text not null,
  label text not null,
  amount numeric(10, 2) not null,
  category text not null default 'other',
  created_at timestamptz not null default now()
);

create table if not exists orders (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id) on delete cascade,
  code text not null,
  room_number text not null,
  guest_name text not null default '',
  items jsonb not null default '[]'::jsonb,
  total numeric(10, 2) not null default 0,
  notes text,
  staff_note text,
  status text not null default 'placed',
  eta_mins int not null default 25,
  language_code text,
  created_at timestamptz not null default now()
);

create table if not exists tickets (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id) on delete cascade,
  code text not null,
  type text not null,
  room_number text not null,
  guest_name text not null default '',
  title text not null,
  details text not null default '',
  staff_note text,
  status text not null default 'open',
  priority text not null default 'normal',
  language_code text,
  created_at timestamptz not null default now()
);

create table if not exists wakeups (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id) on delete cascade,
  room_number text not null,
  time text not null,
  created_at timestamptz not null default now()
);

create table if not exists checkouts (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id) on delete cascade,
  room_number text not null,
  guest_name text not null default '',
  total numeric(10, 2) not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_orders_property_created on orders (property_id, created_at desc);
create index if not exists idx_tickets_property_created on tickets (property_id, created_at desc);
create index if not exists idx_folio_property_room on folio_entries (property_id, room_number);
create index if not exists idx_rooms_property on rooms (property_id);
create index if not exists idx_menu_property on menu_items (property_id);
`;

// ---------------------------------------------------------------------------
// Demo property
// ---------------------------------------------------------------------------

export const DEMO = {
  slug: "aranya",
  name: "Aranya Beach Resort",
  location: "Candolim, Goa",
  phone: "+91 832 555 0142",
  email: "stay@aranya.example",
  wifiNetwork: "Aranya_Guest",
  wifiPassword: "aranya2026",
  checkinTime: "2:00 PM",
  checkoutTime: "11:00 AM",
  apiKey: "ak_aranya_demo_key",
  ownerEmail: "owner@aranya.demo",
  ownerPassword: "atithi-demo",
  staffEmail: "desk@aranya.demo",
  staffPassword: "atithi-desk",
  facts: [
    "Breakfast: 7 to 10:30 AM at Saffron, the poolside restaurant on the ground floor; complimentary for in-house guests.",
    "Saffron: lunch 12:30 to 3:30 PM, dinner 7 to 11 PM. Room service: all-day menu, 7 AM to 11:30 PM, last order 11 PM.",
    "Coconut Grove bar: 11 AM to 11 PM, beachside.",
    "Pool: 7 AM to 8 PM; kids pool until 7 PM; towels at the pool deck. The beach is a 2-minute walk through Gate 3; beach towels are available there.",
    "Gym: open 24/7 on Level 1; carry your key card.",
    "Sukha Spa: 9 AM to 9 PM. For appointments, take the preferred slot and use escalate_to_human.",
    "Late checkout until 2 PM is free and subject to availability; after 2 PM it is 1,000 rupees plus taxes and needs front-desk approval.",
    "Airport transfers: Mopa (GOX) about 50 minutes; Dabolim (GOI) about 45 minutes. Use book_taxi.",
    "Parking is free. Smoking is not allowed in rooms; the designated smoking area is near the garden.",
    "Laundry: pickup before 10 AM, returned the same day; express service in 3 hours.",
    "Doctor on call and emergencies: use escalate_to_human with urgency urgent.",
  ].join("\n"),
} as const;

export function demoRoomKey(room: string): string {
  return `aranya-${room}-demo`;
}

export function demoGuestPath(room = "204"): string {
  return `/r/${DEMO.slug}/${room}?k=${demoRoomKey(room)}`;
}

/** Starter facts written into a freshly created property (owner can edit them later). */
export function starterFacts(): string {
  return [
    "Breakfast: 7:00 to 10:30 AM at the main restaurant; complimentary for in-house guests.",
    "Room service: 7:00 AM to 11:00 PM, last order at 10:30 PM.",
    "Pool: 7:00 AM to 8:00 PM; towels available at the pool deck.",
    "Gym: open 24/7; carry your room key card.",
    "Late checkout until 2:00 PM is free and subject to availability; after 2 PM it is 1,000 rupees plus taxes and needs front-desk approval.",
    "Parking is free. Smoking is not allowed in rooms; ask the front desk for the designated area.",
    "Laundry: pickup before 10:00 AM, returned the same day.",
    "Airport transfers: use book_taxi with the destination and pickup time.",
    "Doctor on call and emergencies: use escalate_to_human with urgency urgent.",
    "For anything not covered here (spa bookings, special requests, complaints), use escalate_to_human.",
  ].join("\n");
}

/** Starter menu for a new hotel — same 21 dishes as the demo property. */
export function starterMenu(): MenuItem[] {
  return MENU.map((m) => ({ ...m }));
}

const MENU_CATEGORIES: MenuCategory[] = ["beverages", "snacks", "mains", "desserts"];

function normalizeCategory(value: unknown): MenuCategory {
  return MENU_CATEGORIES.includes(value as MenuCategory) ? (value as MenuCategory) : "mains";
}

export function slugify(input: string): string {
  const slug = input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return slug || "hotel";
}

function days(n: number): Date {
  return new Date(Date.now() + n * 86_400_000);
}

function minutesAgo(n: number): Date {
  return new Date(Date.now() - n * 60_000);
}

// ---------------------------------------------------------------------------
// Bootstrap
// ---------------------------------------------------------------------------

export async function initAndSeed(pool: pg.Pool): Promise<void> {
  const client = await pool.connect();
  try {
    // Session-level lock so concurrent cold starts don't race CREATE TABLE.
    await client.query("select pg_advisory_lock(918273646)");
    try {
      await client.query(SCHEMA_SQL);
      await client.query("BEGIN");
      // Serialize the seed itself across instances/processes.
      await client.query("select pg_advisory_xact_lock(918273645)");
      const existing = await client.query("select id from properties where slug = $1", [DEMO.slug]);
      if ((existing.rowCount ?? 0) === 0) {
        await seedDemo(client);
      }
      await client.query("COMMIT");
    } catch (err) {
      try {
        await client.query("ROLLBACK");
      } catch {
        /* ignore */
      }
      throw err;
    } finally {
      await client.query("select pg_advisory_unlock(918273646)").catch(() => {});
    }
  } finally {
    client.release();
  }
}

async function seedDemo(client: pg.PoolClient): Promise<void> {
  const prop = await client.query(
    `insert into properties (slug, name, location, phone, email, wifi_network, wifi_password, checkin_time, checkout_time, facts, api_key, onboarded)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,true) returning id`,
    [
      DEMO.slug,
      DEMO.name,
      DEMO.location,
      DEMO.phone,
      DEMO.email,
      DEMO.wifiNetwork,
      DEMO.wifiPassword,
      DEMO.checkinTime,
      DEMO.checkoutTime,
      DEMO.facts,
      DEMO.apiKey,
    ],
  );
  const propertyId = prop.rows[0].id as string;

  await client.query(
    `insert into users (property_id, email, name, password_hash, role) values
      ($1, $2, $3, $4, 'owner'),
      ($1, $5, $6, $7, 'staff')`,
    [
      propertyId,
      DEMO.ownerEmail,
      "Aranya Owner",
      hashPassword(DEMO.ownerPassword),
      DEMO.staffEmail,
      "Front Desk",
      hashPassword(DEMO.staffPassword),
    ],
  );

  // Rooms
  const roomRows: Array<[string, string, string, number, string, Date, Date]> = [
    ["204", "Deluxe Garden View", "Aarav Sharma", 2, "occupied", days(-2), days(1)],
    ["112", "Premium Pool View", "Meera Iyer", 2, "occupied", days(-1), days(2)],
    ["210", "Deluxe Garden View", "Rohan & Kavya Mehta", 2, "occupied", days(-2), days(0)],
  ];
  for (const [number, type, guest, guests, status, checkIn, checkOut] of roomRows) {
    await client.query(
      `insert into rooms (property_id, number, room_type, guest_name, guests, status, access_key, check_in, check_out, stay_started_at)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [propertyId, number, type, guest, guests, status, demoRoomKey(number), checkIn, checkOut, minutesAgo(number === "204" ? 2 * 1440 : number === "112" ? 1440 : 2 * 1440)],
    );
  }

  // Menu
  for (const item of MENU) {
    await client.query(
      `insert into menu_items (property_id, item_key, name, price, category, veg, prep_mins, available)
       values ($1,$2,$3,$4,$5,$6,$7,true)`,
      [propertyId, item.id, item.name, item.price, normalizeCategory(item.category), item.veg, item.prepMins],
    );
  }

  // Folio entries
  const folios: Array<[string, string, number, string, Date]> = [
    ["204", "Room tariff — Deluxe Garden View (2 nights)", 16000, "room", minutesAgo(52 * 60)],
    ["204", "Sukha Spa — Aroma massage (60 min)", 2400, "spa", minutesAgo(28 * 60)],
    ["204", "Laundry — express service", 650, "other", minutesAgo(22 * 60)],
    ["204", "Mini bar — snacks & beverages", 480, "fnb", minutesAgo(5 * 60)],
    ["112", "Room tariff — Premium Pool View (3 nights)", 28500, "room", minutesAgo(50 * 60)],
    ["112", "Coconut Grove — dinner", 1850, "fnb", minutesAgo(20 * 60)],
    ["210", "Room tariff — Deluxe Garden View (3 nights)", 24000, "room", minutesAgo(70 * 60)],
  ];
  for (const [room, label, amount, category, createdAt] of folios) {
    await client.query(
      `insert into folio_entries (property_id, room_number, label, amount, category, created_at) values ($1,$2,$3,$4,$5,$6)`,
      [propertyId, room, label, amount, category, createdAt],
    );
  }

  // One delivered order + a few tickets so the dashboard looks alive
  await client.query(
    `insert into orders (property_id, code, room_number, guest_name, items, total, status, eta_mins, created_at)
     values ($1,$2,$3,$4,$5::jsonb,$6,'delivered',25,$7)`,
    [
      propertyId,
      "ORD-4802",
      "112",
      "Meera Iyer",
      JSON.stringify([
        { id: "filter-coffee", name: "Filter Coffee", qty: 1, price: 160 },
        { id: "veg-club-sandwich", name: "Veg Club Sandwich", qty: 1, price: 420 },
      ]),
      580,
      minutesAgo(55),
    ],
  );

  const tickets: Array<[string, string, string, string, string, string, string, string, number]> = [
    ["REQ-7301", "housekeeping", "112", "Meera Iyer", "Extra bath towels", "Two extra bath towels and one shower cap.", "in_progress", "normal", 18],
    ["REQ-7294", "maintenance", "210", "Rohan & Kavya Mehta", "AC filter cleaning", "Airflow felt weak. Filter cleaned and unit tested; cooling is normal now.", "resolved", "normal", 135],
    ["REQ-7288", "housekeeping", "204", "Aarav Sharma", "Extra pillows", "Two extra pillows delivered.", "resolved", "normal", 170],
  ];
  for (const [code, type, room, guest, title, details, status, priority, mins] of tickets) {
    await client.query(
      `insert into tickets (property_id, code, type, room_number, guest_name, title, details, status, priority, created_at)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [propertyId, code, type, room, guest, title, details, status, priority, minutesAgo(mins)],
    );
  }
}
