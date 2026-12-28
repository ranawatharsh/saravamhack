// Static configuration for the demo property: Aranya Beach Resort, Goa.
// In a real deployment this would come from the hotel's PMS / menu database.

import type { MenuItem, RoomInfo } from "./types";

export const HOTEL = {
  name: "Aranya Beach Resort",
  shortName: "Aranya",
  location: "Candolim, Goa",
  phone: "+91 832 555 0142",
  email: "stay@aranya.example",
  checkIn: "2:00 PM",
  checkOut: "11:00 AM",
  wifiNetwork: "Aranya_Guest",
  wifiPassword: "aranya2026",
} as const;

/** The voice concierge runs on the in-room tablet of this room. */
export const CURRENT_ROOM = "204";

export const ROOMS: RoomInfo[] = [
  {
    number: "204",
    type: "Deluxe Garden View",
    guestName: "Aarav Sharma",
    guests: 2,
    checkIn: "24 Dec",
    checkOut: "27 Dec",
    email: "aarav.sharma@example.com",
    breakfastIncluded: true,
  },
  {
    number: "112",
    type: "Premium Pool View",
    guestName: "Meera Iyer",
    guests: 2,
    checkIn: "25 Dec",
    checkOut: "28 Dec",
    email: "meera.iyer@example.com",
    breakfastIncluded: true,
  },
  {
    number: "210",
    type: "Deluxe Garden View",
    guestName: "Rohan & Kavya Mehta",
    guests: 2,
    checkIn: "23 Dec",
    checkOut: "26 Dec",
    email: "rohan.mehta@example.com",
    breakfastIncluded: false,
  },
];

export function getRoom(room: string): RoomInfo {
  return ROOMS.find((r) => r.number === room) ?? ROOMS[0];
}

export const MENU: MenuItem[] = [
  // Beverages
  { id: "masala-chai", name: "Masala Chai", price: 180, category: "beverages", veg: true, prepMins: 8 },
  { id: "filter-coffee", name: "Filter Coffee", price: 160, category: "beverages", veg: true, prepMins: 8 },
  { id: "fresh-lime-soda", name: "Fresh Lime Soda", price: 150, category: "beverages", veg: true, prepMins: 6 },
  { id: "mango-lassi", name: "Mango Lassi", price: 220, category: "beverages", veg: true, prepMins: 7 },
  { id: "tender-coconut", name: "Tender Coconut Water", price: 140, category: "beverages", veg: true, prepMins: 5 },
  { id: "bottled-water", name: "Bottled Mineral Water", price: 60, category: "beverages", veg: true, prepMins: 3 },
  // Snacks
  { id: "veg-club-sandwich", name: "Veg Club Sandwich", price: 420, category: "snacks", veg: true, prepMins: 15 },
  { id: "paneer-tikka", name: "Paneer Tikka", price: 460, category: "snacks", veg: true, prepMins: 18 },
  { id: "chicken-wings", name: "Honey Chilli Chicken Wings", price: 520, category: "snacks", veg: false, prepMins: 18 },
  { id: "masala-fries", name: "Masala French Fries", price: 260, category: "snacks", veg: true, prepMins: 12 },
  { id: "masala-peanuts", name: "Masala Peanuts", price: 180, category: "snacks", veg: true, prepMins: 6 },
  // Mains
  { id: "dal-makhani", name: "Dal Makhani with Steamed Rice", price: 480, category: "mains", veg: true, prepMins: 20 },
  { id: "paneer-butter-masala", name: "Paneer Butter Masala with Butter Naan", price: 560, category: "mains", veg: true, prepMins: 20 },
  { id: "chicken-biryani", name: "Chicken Dum Biryani with Raita", price: 620, category: "mains", veg: false, prepMins: 25 },
  { id: "veg-hakka-noodles", name: "Veg Hakka Noodles", price: 380, category: "mains", veg: true, prepMins: 18 },
  { id: "goan-fish-curry", name: "Goan Fish Curry with Rice", price: 680, category: "mains", veg: false, prepMins: 22 },
  { id: "margherita-pizza", name: "Wood-Fired Margherita Pizza", price: 540, category: "mains", veg: true, prepMins: 18 },
  { id: "aloo-paratha", name: "Aloo Paratha with Curd & Pickle", price: 300, category: "mains", veg: true, prepMins: 15 },
  { id: "masala-omelette", name: "Masala Omelette with Toast", price: 320, category: "mains", veg: false, prepMins: 12 },
  // Desserts
  { id: "gulab-jamun", name: "Gulab Jamun (2 pieces)", price: 220, category: "desserts", veg: true, prepMins: 6 },
  { id: "brownie-sundae", name: "Chocolate Brownie with Ice Cream", price: 320, category: "desserts", veg: true, prepMins: 8 },
];

export function getMenuItem(id: string): MenuItem | undefined {
  return MENU.find((m) => m.id === id);
}

/** Compact menu reference used inside the agent's system prompt and tool descriptions. */
export function menuPromptBlock(items: MenuItem[] = MENU): string {
  const byCat: Record<string, MenuItem[]> = {};
  for (const item of items) {
    (byCat[item.category] ??= []).push(item);
  }
  const titles: Record<string, string> = {
    beverages: "Beverages",
    snacks: "Snacks",
    mains: "Mains",
    desserts: "Desserts",
  };
  return Object.entries(byCat)
    .map(
      ([cat, items]) =>
        `${titles[cat]}: ` +
        items
          .map((i) => `${i.id} = ${i.name} (₹${i.price}${i.veg ? ", veg" : ", non-veg"})`)
          .join("; "),
    )
    .join("\n");
}
