"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "../Icons";
import type { MenuCategory, MenuRecord } from "@/lib/types";

const CATEGORIES: Array<{ value: MenuCategory; label: string }> = [
  { value: "beverages", label: "Beverages" },
  { value: "snacks", label: "Snacks" },
  { value: "mains", label: "Mains" },
  { value: "desserts", label: "Desserts" },
];

const CATEGORY_LABEL: Record<string, string> = { beverages: "Beverages", snacks: "Snacks", mains: "Mains", desserts: "Desserts" };

export default function MenuClient({ items }: { items: MenuRecord[] }) {
  const router = useRouter();
  const [rows, setRows] = useState<MenuRecord[]>(items);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [newItem, setNewItem] = useState({ name: "", category: "snacks" as MenuCategory, price: 250, prepMins: 15, veg: true });

  useEffect(() => {
    setRows(items);
  }, [items]);

  async function addItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    if (!newItem.name.trim()) return;
    setAdding(true);
    try {
      const res = await fetch("/api/admin/menu", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newItem),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; item?: MenuRecord };
      if (!res.ok || !json.ok) throw new Error(json.error || "Couldn't add the item.");
      setNotice(`“${json.item?.name}” added to the menu.`);
      setNewItem({ name: "", category: "snacks", price: 250, prepMins: 15, veg: true });
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't add the item.");
    } finally {
      setAdding(false);
    }
  }

  return (
    <div className="admin-page">
      <div className="admin-page-head">
        <div>
          <div className="eyebrow">
            <span className="eyebrow-line" aria-hidden="true" />
            Room service menu
          </div>
          <h1 className="page-title">
            What Atithi can <em>send to a room.</em>
          </h1>
          <p className="page-sub">
            Atithi only orders items that are on this list and available. It matches what guests say in English, Hindi or Hinglish to these
            names and prices — anything else gets a polite apology and the closest alternative.
          </p>
        </div>
      </div>

      {error && (
        <div className="error-banner" role="alert" style={{ marginBottom: 16 }}>
          <Icon name="alert" size={16} />
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} aria-label="Dismiss">
            ×
          </button>
        </div>
      )}
      {notice && (
        <div className="form-msg ok" role="status" style={{ marginBottom: 16 }}>
          <Icon name="check" size={15} /> {notice}
        </div>
      )}

      <section className="card pad-card" style={{ marginBottom: 18 }}>
        <div className="card-eyebrow">Add an item</div>
        <h2 className="card-title">New menu item</h2>
        <form className="admin-form" onSubmit={addItem}>
          <div className="form-grid form-grid-4">
            <label className="field">
              <span>Item name</span>
              <input value={newItem.name} onChange={(e) => setNewItem({ ...newItem, name: e.target.value })} placeholder="e.g. Chicken Tikka Roll" required />
            </label>
            <label className="field">
              <span>Category</span>
              <select value={newItem.category} onChange={(e) => setNewItem({ ...newItem, category: e.target.value as MenuCategory })}>
                {CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Price (₹)</span>
              <input type="number" min={0} step={10} value={newItem.price} onChange={(e) => setNewItem({ ...newItem, price: Number(e.target.value) || 0 })} />
            </label>
            <label className="field">
              <span>Prep time (min)</span>
              <input type="number" min={1} max={180} value={newItem.prepMins} onChange={(e) => setNewItem({ ...newItem, prepMins: Number(e.target.value) || 15 })} />
            </label>
          </div>
          <div className="form-actions">
            <label className="check-label">
              <input type="checkbox" checked={newItem.veg} onChange={(e) => setNewItem({ ...newItem, veg: e.target.checked })} /> Vegetarian
            </label>
            <button type="submit" className="btn-primary" disabled={adding}>
              {adding ? "Adding…" : "Add to menu"}
            </button>
          </div>
        </form>
      </section>

      <div className="menu-list">
        {rows.length === 0 && (
          <div className="card pad-card">
            <p className="empty-note" style={{ margin: 0 }}>
              Your menu is empty. Add a few dishes above so guests can order by voice.
            </p>
          </div>
        )}
        {rows.map((item) => (
          <MenuRow key={item.id} item={item} onSaved={() => router.refresh()} />
        ))}
      </div>
    </div>
  );
}

function MenuRow({ item, onSaved }: { item: MenuRecord; onSaved: () => void }) {
  const [draft, setDraft] = useState<MenuRecord>(item);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setDraft(item);
  }, [item]);

  const dirty =
    draft.name !== item.name ||
    draft.price !== item.price ||
    draft.category !== item.category ||
    draft.prepMins !== item.prepMins ||
    draft.veg !== item.veg ||
    draft.available !== item.available;

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/menu/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: draft.name,
          price: draft.price,
          category: draft.category,
          prepMins: draft.prepMins,
          veg: draft.veg,
          available: draft.available,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) throw new Error(json.error || "Couldn't save.");
      setSaved(true);
      window.setTimeout(() => setSaved(false), 1600);
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save.");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm(`Delete “${item.name}” from the menu?`)) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/menu/${item.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Couldn't delete.");
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't delete.");
      setBusy(false);
    }
  }

  return (
    <div className={`menu-row card ${draft.available ? "" : "is-off"}`}>
      <div className="menu-row-fields">
        <label className="field menu-name">
          <span>Name</span>
          <input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
        </label>
        <label className="field menu-cat">
          <span>Category</span>
          <select value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value as MenuCategory })}>
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {CATEGORY_LABEL[c.value]}
              </option>
            ))}
          </select>
        </label>
        <label className="field menu-price">
          <span>₹</span>
          <input type="number" min={0} step={10} value={draft.price} onChange={(e) => setDraft({ ...draft, price: Number(e.target.value) || 0 })} />
        </label>
        <label className="field menu-prep">
          <span>Prep (min)</span>
          <input type="number" min={1} max={180} value={draft.prepMins} onChange={(e) => setDraft({ ...draft, prepMins: Number(e.target.value) || 15 })} />
        </label>
        <label className="check-label menu-veg">
          <input type="checkbox" checked={draft.veg} onChange={(e) => setDraft({ ...draft, veg: e.target.checked })} /> Veg
        </label>
        <label className="check-label menu-avail">
          <input type="checkbox" checked={draft.available} onChange={(e) => setDraft({ ...draft, available: e.target.checked })} /> Available
        </label>
      </div>
      <div className="menu-row-actions">
        <code className="menu-key" title="Menu id used by the agent">
          {item.itemKey}
        </code>
        {error && <span className="menu-err">{error}</span>}
        {saved && (
          <span className="menu-saved">
            <Icon name="check" size={13} /> Saved
          </span>
        )}
        <button type="button" className="mini-btn primary" onClick={save} disabled={busy || !dirty}>
          {busy ? "Saving…" : dirty ? "Save" : "Saved"}
        </button>
        <button type="button" className="mini-btn danger" onClick={remove} disabled={busy}>
          Delete
        </button>
      </div>
    </div>
  );
}
