"use strict";

const defaultTextFont = "system-sans";
const systemFonts = new Map([
  [defaultTextFont, { name: "System Sans", css: "system-ui, sans-serif" }],
  ["system-serif", { name: "System Serif", css: "serif" }],
  ["system-mono", { name: "System Mono", css: "monospace" }],
  ["georgia", { name: "Georgia", css: "Georgia, serif" }],
  ["verdana", { name: "Verdana", css: "Verdana, sans-serif" }],
]);
const importedFonts = new Map();
const pendingFontImports = new Map();
let hiddenSystemFonts = new Set();
let fontDatabase;
let fontCatalog;
let fontLibraryReady;

function textTypeface(id) {
  return systemFonts.get(id) || importedFonts.get(id) || systemFonts.get(defaultTextFont);
}
function fontStore(mode, action) {
  fontDatabase ||= new Promise((resolve, reject) => {
    const request = indexedDB.open("dp-wow-fonts", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("fonts", { keyPath: "name" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return fontDatabase.then(database => new Promise((resolve, reject) => {
    const tx = database.transaction("fonts", mode);
    const request = action(tx.objectStore("fonts"));
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(tx.error || request.error);
  }));
}
function googleFontId(name) { return "google:" + name; }

async function loadFontRecord(record) {
  const id = googleFontId(record.name);
  const alias = "dp-wow-google-" + record.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const faces = record.faces.map(({ bytes, weight, style, unicodeRange }) => {
    return new FontFace(alias, bytes, { weight, style, unicodeRange });
  });
  await Promise.all(faces.map(face => face.load()));
  return { id, name: record.name, css: '"' + alias + '", sans-serif', faces };
}
function registerImportedFont(font) {
  for (const face of font.faces) document.fonts.add(face);
  importedFonts.set(font.id, font);
}
function initFontLibrary() {
  hiddenSystemFonts = new Set(store.get("dp-wow:hidden-system-fonts") || []);
  const select = $("#text-font");
  select.addEventListener("change", () => setTextFont(select.value));
  fontLibraryReady = (async () => {
    try {
      const records = await fontStore("readonly", fonts => fonts.getAll());
      const restored = await Promise.allSettled(records.map(loadFontRecord));
      for (const result of restored) if (result.status === "fulfilled") registerImportedFont(result.value);
    } catch {
      // The system fonts remain usable when browser storage is unavailable.
    }
    const selected = store.get("dp-wow:text-font");
    if ((systemFonts.has(selected) && !hiddenSystemFonts.has(selected)) || importedFonts.has(selected)) {
      updateTextStyle("font", selected);
    }
    updateFontSelect();
  })();
}
function availableTextFonts() {
  return [...[...systemFonts].filter(([id]) => !hiddenSystemFonts.has(id)), ...importedFonts];
}
function updateFontSelect() {
  const select = $("#text-font");
  const available = availableTextFonts();
  if (!available.some(([id]) => id === textStyle.font)) {
    available.unshift([textStyle.font, textTypeface(textStyle.font)]);
  }
  select.replaceChildren(...available.map(([id, font]) => new Option(font.name, id)));
  select.value = textStyle.font;
  select.title = textTypeface(textStyle.font).name;
}
function setTextFont(id) {
  updateTextStyle("font", id);
  store.set("dp-wow:text-font", id);
  updateFontSelect();
}
function chooseTextFont(id) {
  setTextFont(id);
  modal.close();
  if (textEdit) $("#canvas-text").focus({ preventScroll: true });
}
function bestWeights(weights) {
  const closest = target => weights.reduce((best, weight) => Math.abs(weight - target) < Math.abs(best - target) ? weight : best);
  return weights.length ? [...new Set([closest(400), closest(700)])].sort((a, b) => a - b) : [];
}
function fontStylesheet([name, , normal, italic], preview = false) {
  const weights = preview ? bestWeights(normal).slice(0, 1) : bestWeights(normal);
  const italics = preview ? (weights.length ? [] : bestWeights(italic).slice(0, 1)) : bestWeights(italic);
  let family = name;
  if (italics.length) {
    family += ":ital,wght@" + [...weights.map(weight => "0," + weight), ...italics.map(weight => "1," + weight)].join(";");
  } else if (weights.length !== 1 || weights[0] !== 400) {
    family += ":wght@" + weights.join(";");
  }
  const endpoint = new URL("https://fonts.googleapis.com/css2");
  endpoint.searchParams.set("family", family);
  endpoint.searchParams.set("display", "swap");
  if (preview) endpoint.searchParams.set("text", name);
  return endpoint;
}
function googleFaceDescriptors(stylesheet) {
  const faces = [];
  for (const [, block] of stylesheet.matchAll(/@font-face\s*\{([^}]+)\}/g)) {
    const source = block.match(/url\(\s*['"]?([^\s'")]+)['"]?\s*\)/);
    if (!source) continue;
    const url = new URL(source[1]);
    if (url.origin !== "https://fonts.gstatic.com") continue;
    const descriptor = name => block.match(new RegExp(name + ":\\s*([^;]+)"))?.[1].trim();
    faces.push({
      url: url.href,
      weight: descriptor("font-weight") || "400",
      style: descriptor("font-style") || "normal",
      unicodeRange: descriptor("unicode-range") || "U+0-10FFFF",
    });
  }
  return faces;
}
async function importGoogleFont(entry) {
  const id = googleFontId(entry[0]);
  if (importedFonts.has(id)) return importedFonts.get(id);
  if (!pendingFontImports.has(id)) {
    pendingFontImports.set(id, fetchGoogleFont(entry).finally(() => pendingFontImports.delete(id)));
  }
  return pendingFontImports.get(id);
}
async function fetchGoogleFont(entry) {
  const response = await fetch(fontStylesheet(entry), { credentials: "omit" });
  if (!response.ok) throw new Error("Font styles unavailable");
  const descriptors = googleFaceDescriptors(await response.text());
  if (!descriptors.length) throw new Error("No supported font files");
  const files = [...new Set(descriptors.map(face => face.url))];
  const bytesByURL = new Map();
  for (let index = 0; index < files.length; index += 8) {
    await Promise.all(files.slice(index, index + 8).map(async url => {
      const file = await fetch(url, { credentials: "omit" });
      if (!file.ok) throw new Error("Font file unavailable");
      bytesByURL.set(url, await file.arrayBuffer());
    }));
  }
  const record = { name: entry[0], faces: descriptors.map(({ url, ...details }) => ({ ...details, bytes: bytesByURL.get(url) })) };
  const font = await loadFontRecord(record);
  await fontStore("readwrite", fonts => fonts.put(record));
  registerImportedFont(font);
  updateFontSelect();
  return font;
}
function makeFontCard(name, detail, css) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "font-card";
  const label = document.createElement("span");
  label.className = "font-card-name";
  if (css) label.style.fontFamily = css;
  label.textContent = name;
  button.append(label);
  if (detail) {
    const secondary = document.createElement("span");
    secondary.className = "font-card-detail";
    secondary.textContent = detail;
    button.append(secondary);
  }
  return button;
}
function showFontPicker() {
  showModal("Choose font", `
    <div class="font-toolbar">
      <button type="button" class="button" id="font-browse">Get more fonts</button>
      <button type="button" class="button" id="font-restore" hidden>Restore system fonts</button>
    </div>
    <div class="font-grid" id="installed-fonts"></div>
    <p class="note" id="font-picker-status" role="status">Loading fonts…</p>
  `);
  const grid = $("#installed-fonts");
  const status = $("#font-picker-status");
  const restore = $("#font-restore");
  $("#font-browse").addEventListener("click", showGoogleFonts);
  restore.addEventListener("click", () => {
    if (!store.set("dp-wow:hidden-system-fonts", [])) {
      status.textContent = "The font list could not be saved.";
      return;
    }
    hiddenSystemFonts.clear();
    updateFontSelect();
    render();
  });

  async function removeFont(id, card) {
    if (card.disabled) return;
    card.disabled = true;
    try {
      const font = importedFonts.get(id);
      if (font) {
        await fontStore("readwrite", fonts => fonts.delete(font.name));
        for (const face of font.faces) document.fonts.delete(face);
        importedFonts.delete(id);
      } else {
        const hidden = new Set([...hiddenSystemFonts, id]);
        if (!store.set("dp-wow:hidden-system-fonts", [...hidden])) throw new Error("Font list could not be saved");
        hiddenSystemFonts = hidden;
      }
      if (textStyle.font === id) {
        const available = [...systemFonts.keys()].find(key => !hiddenSystemFonts.has(key))
          || importedFonts.keys().next().value || defaultTextFont;
        updateTextStyle("font", available);
        store.set("dp-wow:text-font", available);
      }
      updateFontSelect();
      render();
      if (grid.isConnected) (grid.querySelector("button") || $("#font-browse")).focus({ preventScroll: true });
    } catch {
      card.disabled = false;
      status.textContent = "The font could not be removed.";
    }
  }

  function render() {
    if (!grid.isConnected) return;
    const available = availableTextFonts();
    const cards = available.map(([id, font]) => {
      const card = makeFontCard(font.name, "", font.css);
      card.setAttribute("aria-pressed", String(textStyle.font === id));
      card.title = "Choose " + font.name + " · Right-click to remove";
      card.addEventListener("click", () => chooseTextFont(id));
      card.addEventListener("contextmenu", event => {
        event.preventDefault();
        void removeFont(id, card);
      });
      card.addEventListener("keydown", event => {
        if (event.key === "Delete") { event.preventDefault(); void removeFont(id, card); }
      });
      return card;
    });
    grid.replaceChildren(...cards);
    restore.hidden = !hiddenSystemFonts.size;
    status.textContent = cards.length ? "Right-click a font to remove it." : "Your font list is empty.";
  }
  void fontLibraryReady.then(render);
  if (pendingFontImports.size) void Promise.allSettled(pendingFontImports.values()).then(render);
}
function loadGoogleFontCatalog() {
  fontCatalog ||= fetch("google-fonts.json").then(response => {
    if (!response.ok) throw new Error("Could not read the font catalog");
    return response.json();
  }).catch(error => {
    fontCatalog = null;
    throw error;
  });
  return fontCatalog;
}
async function loadFontNamePreview(entry, signal, isVisible) {
  const options = { credentials: "omit", signal };
  const styles = await fetch(fontStylesheet(entry, true), options);
  if (!styles.ok) throw new Error("Font preview unavailable");
  const [descriptor] = googleFaceDescriptors(await styles.text());
  if (!descriptor || !isVisible()) return;
  const file = await fetch(descriptor.url, options);
  if (!file.ok) throw new Error("Font preview unavailable");
  const bytes = await file.arrayBuffer();
  if (!isVisible()) return;
  const alias = "dp-wow-preview-" + entry[0].toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const { weight, style, unicodeRange } = descriptor;
  return new FontFace(alias, bytes, { weight, style, unicodeRange }).load();
}
function watchFontNamePreviews(grid) {
  const root = grid.closest(".modal-body");
  const entries = new Map();
  const visible = new Set();
  const pending = new Map();
  const loaded = new Map();
  const finished = new WeakSet();
  const observer = window.IntersectionObserver ? new IntersectionObserver(changes => {
    for (const { target, isIntersecting, intersectionRatio } of changes) {
      if (!entries.has(target)) continue;
      if (isIntersecting && intersectionRatio > 0) visible.add(target);
      else {
        visible.delete(target);
        pending.get(target)?.abort();
      }
    }
    loadVisible();
  }, { root }) : null;

  function isVisible(card) {
    if (document.hidden || !modal.open || !visible.has(card) || !grid.contains(card)) return false;
    const clip = root.getBoundingClientRect();
    const rect = card.getBoundingClientRect();
    return rect.right > Math.max(0, clip.left) && rect.left < Math.min(innerWidth, clip.right)
      && rect.bottom > Math.max(0, clip.top) && rect.top < Math.min(innerHeight, clip.bottom);
  }
  function paint(card, face) {
    const name = card.querySelector(".font-card-name");
    name.style.fontFamily = '"' + face.family + '", sans-serif';
    name.style.fontWeight = face.weight;
    name.style.fontStyle = face.style;
    finished.add(card);
  }
  async function load(card, entry) {
    const controller = new AbortController();
    pending.set(card, controller);
    const stillVisible = () => !controller.signal.aborted && isVisible(card);
    try {
      const face = await loadFontNamePreview(entry, controller.signal, stillVisible);
      if (!stillVisible()) return;
      if (face) {
        document.fonts.add(face);
        loaded.set(entry[0], face);
        paint(card, face);
      } else {
        finished.add(card);
      }
    } catch {
      if (!controller.signal.aborted) finished.add(card);
    } finally {
      pending.delete(card);
      loadVisible();
    }
  }
  function loadVisible() {
    for (const card of visible) {
      if (!isVisible(card) || finished.has(card) || pending.has(card)) continue;
      const entry = entries.get(card);
      const face = loaded.get(entry[0]);
      if (face) paint(card, face);
      else if (pending.size < 4) void load(card, entry);
    }
  }
  function onVisibilityChange() {
    if (document.hidden) {
      for (const controller of pending.values()) controller.abort();
    } else {
      loadVisible();
    }
  }
  function clear() {
    observer?.disconnect();
    entries.clear();
    visible.clear();
    for (const controller of pending.values()) controller.abort();
  }
  function dispose() {
    clear();
    for (const face of loaded.values()) document.fonts.delete(face);
    loaded.clear();
    document.removeEventListener("visibilitychange", onVisibilityChange);
    modal.removeEventListener("close", dispose);
  }
  document.addEventListener("visibilitychange", onVisibilityChange);
  modal.addEventListener("close", dispose, { once: true });
  return {
    clear, dispose,
    observe(card, entry) {
      if (!observer) return;
      entries.set(card, entry);
      observer.observe(card);
    },
  };
}
function showGoogleFonts() {
  showModal("Google Fonts", `
    <div class="font-toolbar">
      <button type="button" class="button" id="font-back">My fonts</button>
      <input type="search" id="font-search" aria-label="Search Google Fonts" placeholder="Search Google Fonts">
    </div>
    <p class="note" id="font-search-status" role="status">Loading font catalog…</p>
    <div class="font-grid" id="google-font-results"></div>
    <button type="button" class="button" id="font-more" hidden>Show more</button>
  `);
  const search = $("#font-search");
  const grid = $("#google-font-results");
  const status = $("#font-search-status");
  const more = $("#font-more");
  const previews = watchFontNamePreviews(grid);
  let catalog = [];
  let limit = 24;
  let importing = "";
  let failed = "";
  $("#font-back").addEventListener("click", () => {
    previews.dispose();
    showFontPicker();
  });
  search.addEventListener("input", () => { limit = 24; failed = ""; renderResults(); });
  more.addEventListener("click", () => { limit += 24; renderResults(); });
  search.focus();

  function renderResults() {
    if (!grid.isConnected) return;
    previews.clear();
    const terms = search.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
    const matches = catalog.filter(([name, category]) => terms.every(term => (name + " " + category).toLowerCase().includes(term)));
    const cards = matches.slice(0, limit).map(entry => {
      const [name, category] = entry;
      const font = importedFonts.get(googleFontId(name));
      const detail = font ? "Imported" : importing === name ? "Importing…" : "Import · " + category;
      const card = makeFontCard(name, detail, font?.css);
      card.disabled = Boolean(importing);
      card.setAttribute("aria-label", (font ? "Choose " : "Import ") + name);
      if (!font && !importing) previews.observe(card, entry);
      card.addEventListener("click", async () => {
        if (font) { chooseTextFont(font.id); return; }
        if (importing) return;
        importing = name;
        failed = "";
        renderResults();
        try {
          const installed = await importGoogleFont(entry);
          if (grid.isConnected && modal.open) chooseTextFont(installed.id);
        } catch {
          failed = "Could not import " + name + ". Try again while online.";
        } finally {
          importing = "";
          if (modal.open) renderResults();
        }
      });
      return card;
    });
    grid.replaceChildren(...cards);
    more.hidden = matches.length <= limit;
    status.textContent = importing ? "Importing " + importing + "…" : failed
      || (matches.length ? "Choose a font to import and use it." : "No matching fonts.");
  }

  void loadGoogleFontCatalog().then(result => {
    if (!modal.open || !grid.isConnected) return;
    catalog = result;
    renderResults();
  }).catch(() => {
    status.textContent = "The font catalog could not be loaded.";
  });
}
