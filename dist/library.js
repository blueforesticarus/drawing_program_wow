"use strict";

window.DrawingStore = (() => {
  const prefix = "pixel-desk:journal:";
  const fallbackPrefix = "pixel-desk:drawing:";
  let database;
  let themeDatabase;
  function transaction(mode, operation, connection = database, storeName = "drawings") {
    return new Promise((resolve, reject) => {
      const tx = connection.transaction(storeName, mode);
      const request = operation(tx.objectStore(storeName));
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = tx.onerror = () => reject(tx.error || request.error);
    });
  }
  function entries(keyPrefix) {
    const items = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key?.startsWith(keyPrefix)) {
          try { items.push(JSON.parse(localStorage.getItem(key))); } catch {}
        }
      }
    } catch {}
    return items.filter(Boolean);
  }
  function set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
  }
  function get(key) {
    try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
  }
  function remove(key) {
    try { localStorage.removeItem(key); } catch {}
  }
  function openThemeDatabase() {
    return themeDatabase ??= new Promise((resolve, reject) => {
      const request = indexedDB.open("pixel-desk-themes", 1);
      request.onupgradeneeded = () => request.result.createObjectStore("themes");
      request.onsuccess = () => resolve(request.result);
      request.onerror = request.onblocked = () => reject(request.error);
    });
  }
  async function readTheme() {
    const local = get("pixel-desk:theme");
    if (local) return local;
    try { return await transaction("readonly", store => store.get("active"), await openThemeDatabase(), "themes"); }
    catch { return null; }
  }
  async function writeTheme(theme) {
    try {
      await transaction("readwrite", store => store.put(theme, "active"), await openThemeDatabase(), "themes");
      remove("pixel-desk:theme");
      return true;
    } catch { return false; }
  }
  async function open() {
    try {
      database = await new Promise((resolve, reject) => {
        const request = indexedDB.open("pixel-desk-library", 1);
        request.onupgradeneeded = () => request.result.createObjectStore("drawings", { keyPath: "id" });
        request.onsuccess = () => resolve(request.result);
        request.onerror = request.onblocked = () => reject(request.error);
      });
    } catch {}
    const merged = new Map();
    const stored = database ? await transaction("readonly", store => store.getAll()).catch(() => []) : [];
    for (const record of [...stored, ...entries(fallbackPrefix), ...entries(prefix)]) {
      if (!merged.has(record.id) || merged.get(record.id).updated <= record.updated) merged.set(record.id, record);
    }
    for (const record of merged.values()) {
      if (get(prefix + record.id)?.updated === record.updated) void write(record);
    }
    return [...merged.values()].filter(record => !record.deleted);
  }
  async function write(record) {
    const key = prefix + record.id;
    const journaled = set(key, record);
    try {
      if (!database) throw new Error("IndexedDB unavailable");
      await transaction("readwrite", store => record.deleted ? store.delete(record.id) : store.put(record));
      if (get(key)?.updated === record.updated) remove(key);
      const fallback = get(fallbackPrefix + record.id);
      if (fallback && fallback.updated <= record.updated) remove(fallbackPrefix + record.id);
      return true;
    } catch {
      const persisted = record.deleted
        ? (remove(fallbackPrefix + record.id), journaled)
        : set(fallbackPrefix + record.id, record);
      if (persisted && !record.deleted && get(key)?.updated === record.updated) remove(key);
      return persisted || journaled;
    }
  }
  return { open, write, set, get, readTheme, writeTheme };
})();
