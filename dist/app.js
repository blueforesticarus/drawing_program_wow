"use strict";

const $ = selector => document.querySelector(selector);
const art = $("#art");
const ctx = art.getContext("2d", { willReadFrequently: true });
const overlay = $("#overlay");
const preview = overlay.getContext("2d");
const viewport = $("#viewport");
const sheet = $("#sheet");
const modal = $("#modal");
const store = window.DrawingStore;
const icons = {
  pencil: '<path d="m4 16-1 5 5-1L20 8l-4-4Z"/><path d="m14 6 4 4M4 16l4 4"/>',
  brush: '<path d="M8 15 17 4c3-3 6 0 3 3l-9 10M8 15c-3-1-4 2-4 4l-2 2c5 1 10 0 9-4z"/>',
  spray: '<rect x="6" y="10" width="9" height="11" rx="2"/><path d="M8 10V7h5v3m4-3h.1m3-2h.1m0 4h.1M17 3h.1"/>',
  eraser: '<path d="m4 13 9-9a2 2 0 0 1 3 0l4 4a2 2 0 0 1 0 3l-9 9H8l-4-4a2 2 0 0 1 0-3Z"/><path d="m8 9 8 8m-5 3h10"/>',
  fill: '<path d="m4 12 7-7 8 8-7 7a2 2 0 0 1-3 0l-5-5a2 2 0 0 1 0-3zm3-8 6 6M3 13h16m1 2s-2 3-2 4a2 2 0 0 0 4 0c0-1-2-4-2-4Z"/>',
  picker: '<path d="m11 7 6 6m-5-6 3-3a3 3 0 0 1 5 4l-3 4m-6-4-7 7-1 5 5-1 8-8"/>',
  select: '<rect x="4" y="4" width="16" height="16" rx="1" stroke-dasharray="2.5 2.7"/>',
  lasso: '<path d="M10 17c-7-1-8-7-4-10 3-2 4 1 7-2 3-3 9 0 8 5 0 4-5 7-9 7-4 0-3 5 2 4" stroke-dasharray="2.2 2.5"/>',
  text: '<path d="M5 7V4h14v3m-7-3v16m-4 0h8"/>',
  line: '<path d="m5 19 14-14"/>',
  curve: '<path d="M4 18c3-15 13 4 16-11"/><path d="M4 18h.1M20 7h.1"/>',
  rectangle: '<rect x="4" y="6" width="16" height="12" rx=".5"/>',
  rounded: '<rect x="4" y="6" width="16" height="12" rx="4"/>',
  ellipse: '<ellipse cx="12" cy="12" rx="8" ry="6"/>',
  polygon: '<path d="m4 16 4-11 7 3 5 8-8 4Z"/>',
  magnifier: '<circle cx="10" cy="10" r="5.5"/><path d="m14 14 6 6m-13-10h6m-3-3v6"/>',
  hand: '<path d="M8 13V6a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-5a1.5 1.5 0 0 1 3 0v6-3a1.5 1.5 0 0 1 3 0v5c0 5-2 7-6 7h-2c-3 0-4-2-6-4l-2-3a1.5 1.5 0 0 1 2-2z"/>',
  file: '<path d="M6 3h8l5 5v13H6zM14 3v6h5"/>',
  theme: '<path d="M12 4a8 8 0 1 0 0 16h1a2 2 0 0 0 1-4c-1-1 0-2 2-2h2a2 2 0 0 0 2-2 8 8 0 0 0-8-8ZM7 11h.1m2-3h.1m4-1h.1m4 3h.1"/>',
  download: '<path d="M12 3v12m-4-4 4 4 4-4M5 16v4h14v-4"/>',
  undo: '<path d="m8 5-5 5 5 5m-5-5h11a5 5 0 0 1 0 10h-3"/>',
  redo: '<path d="m16 5 5 5-5 5m5-5H10a5 5 0 0 0 0 10h3"/>',
  save: '<path d="M5 4h12l3 3v13H5zM9 4v5h7V4M8 20v-7h9v7"/>',
  library: '<rect x="5" y="7" width="15" height="13" rx="2"/><path d="M8 4h9M5 17l4-4 3 3 3-4 5 5m-11-6h.1"/>',
  local: '<rect x="4" y="5" width="16" height="12" rx="2"/><path d="M9 21h6m-3-4v4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  swap: '<path d="M4 8h15m-4-4 4 4-4 4m5 4H5m4-4-4 4 4 4"/>',
  keyboard: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 10h.1m3 0h.1m3 0h.1m3 0h.1M7 14h.1m3 0h7"/>',
  fit: '<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/><rect x="8" y="8" width="8" height="8" rx="1"/>',
  more: '<path d="M5 12h.1m7 0h.1m7 0h.1" stroke-width="3"/>',
};
const tools = [
  ["pencil", "Pencil", "P"], ["brush", "Brush", "B"], ["spray", "Airbrush", "J"],
  ["eraser", "Eraser", "E"], ["fill", "Fill", "F"], ["picker", "Eyedropper", "I"],
  ["select", "Rectangular select", "S"], ["lasso", "Free-form select", "L"], ["text", "Text", "T"],
  ["line", "Line", "N"], ["curve", "Curve", "C"], ["rectangle", "Rectangle", "R"],
  ["rounded", "Rounded rectangle", "U"], ["ellipse", "Ellipse", "O"], ["polygon", "Polygon", "G"],
  ["magnifier", "Magnifier", "Z"], ["hand", "Pan", "H"],
];
const palette = [
  "#28223b","#ffffff","#4b4455","#e7e2eb","#77717f","#b3adb9","#9d343f","#f19b92",
  "#e14657","#f7c4cd","#e77e40","#f8cf9a","#eebb40","#f8e9ac","#698033","#c9dd9d",
  "#288355","#8fd8ac","#238387","#91e0db","#345cae","#a2baf0","#5846a5","#c7b6f0",
  "#85498d","#e5addc","#8d593d","#d8b69d","#000000","#c0c0c0",
];
const baseTheme = { preset: "Lavender", font: "", mono: "", colors: {}, icons: {}, css: "" };
let theme = { ...baseTheme, ...(store.get("pixel-desk:theme") || {}) };
const shapes = new Set(["line", "curve", "rectangle", "rounded", "ellipse", "polygon"]);
const brushTools = new Set(["pencil", "brush", "eraser", "spray"]);
const defaults = { pencil: 1, brush: 8, eraser: 12, spray: 20 };
let tool = "pencil";
let foreground = "#28223b";
let background = "#ffffff";
let zoom = 1;
let autoFit = true;
let grid = false;
let current;
let ready = false;
let busy = false;
let saveNumber = Date.now();
let toastTimer;
let history = [];
let future = [];
let historySize = 0;
let gesture;
let selection;
let curve;
let polygon;
let textEdit;
let copied;
let colorTarget;
let menuAnchor;
let menus;
const records = new Map();
const sizes = { ...defaults };
const maxSide = 4096;
const maxHistory = 40 * 1024 * 1024;

function iconMarkup(name) {
  return icons[name] ? '<svg viewBox="0 0 24 24" aria-hidden="true">' + icons[name] + '</svg>' : "";
}

function renderIcons(root = document) {
  for (const el of root.querySelectorAll("[data-icon]")) {
    const name = el.dataset.icon;
    const replacement = theme.icons[name];
    if (typeof replacement === "string" && /^data:image\/(png|jpeg|webp|gif|svg\+xml|x-icon|vnd\.microsoft\.icon);base64,/i.test(replacement)) {
      const image = new Image();
      image.alt = "";
      image.src = replacement;
      el.replaceChildren(image);
    } else {
      el.innerHTML = iconMarkup(name);
    }
  }
}
function notify(message) {
  $("#toast").textContent = message;
  $("#toast").hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $("#toast").hidden = true; }, 3200);
}
function saveStatus(message, warning = false) {
  $("#save-status").dataset.state = warning ? "warning" : "ok";
  $("#save-text").textContent = message;
}
function newId() {
  return globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2);
}
function revision() {
  saveNumber = Math.max(Date.now(), saveNumber + 1);
  return saveNumber;
}
function updateHistoryButtons() {
  document.querySelector('[data-action="undo"]').disabled = !history.length && !selection && !curve && !polygon;
  document.querySelector('[data-action="redo"]').disabled = !future.length;
}
function capture() {
  return ctx.getImageData(0, 0, art.width, art.height);
}
function checkpoint(before = capture()) {
  history.push(before);
  historySize += before.data.byteLength;
  while (history.length > 1 && (historySize > maxHistory || history.length > 32)) {
    historySize -= history.shift().data.byteLength;
  }
  future = [];
  updateHistoryButtons();
}
function resetHistory() {
  history = [];
  future = [];
  historySize = 0;
  updateHistoryButtons();
}
function applySnapshot(snapshot) {
  if (art.width !== snapshot.width || art.height !== snapshot.height) setCanvasSize(snapshot.width, snapshot.height);
  ctx.putImageData(snapshot, 0, 0);
}
function undo() {
  if (selection || curve || polygon) {
    cancelTransient();
    return;
  }
  if (!history.length) return;
  const last = history.pop();
  historySize -= last.data.byteLength;
  future.push(capture());
  applySnapshot(last);
  updateHistoryButtons();
  persist();
}
function redo() {
  if (!future.length) return;
  const before = capture();
  history.push(before);
  historySize += before.data.byteLength;
  applySnapshot(future.pop());
  updateHistoryButtons();
  persist();
}
function thumbnail() {
  const image = document.createElement("canvas");
  image.width = 96;
  image.height = 72;
  const thumb = image.getContext("2d");
  thumb.fillStyle = "#fff";
  thumb.fillRect(0, 0, 96, 72);
  const scale = Math.min(96 / art.width, 72 / art.height);
  const width = art.width * scale;
  const height = art.height * scale;
  thumb.drawImage(art, (96 - width) / 2, (72 - height) / 2, width, height);
  return image.toDataURL("image/png");
}
function persist({ metadataOnly = false } = {}) {
  if (!current) return;
  current = {
    ...current, width: art.width, height: art.height, updated: revision(),
    image: metadataOnly ? current.image : art.toDataURL("image/png"),
    thumb: metadataOnly ? current.thumb : thumbnail(),
  };
  const record = current;
  records.set(record.id, record);
  store.set("pixel-desk:active", record.id);
  renderLibrary();
  saveStatus("Saving…");
  void store.write(record).then(saved => {
    if (current?.updated !== record.updated) return;
    saveStatus(saved ? "Saved locally" : "Storage full", !saved);
    if (!saved) notify("Local storage is full. Export this drawing to keep a copy.");
  });
}
function renderLibrary() {
  const list = $("#drawing-list");
  list.replaceChildren();
  for (const record of [...records.values()].sort((a, b) => b.updated - a.updated)) {
    const card = document.createElement("div");
    card.className = "drawing-card" + (record.id === current?.id ? " active" : "");
    const open = document.createElement("button");
    open.className = "drawing-open";
    open.dataset.drawing = record.id;
    if (record.id === current?.id) open.setAttribute("aria-current", "true");
    const thumb = new Image();
    thumb.alt = "";
    thumb.src = record.thumb;
    const label = document.createElement("span");
    const name = document.createElement("strong");
    name.textContent = record.name;
    const size = document.createElement("small");
    size.textContent = record.width + " × " + record.height;
    label.append(name, size);
    open.append(thumb, label);
    const options = document.createElement("button");
    options.className = "icon-button";
    options.dataset.drawingMenu = record.id;
    options.title = "Options for " + record.name;
    options.setAttribute("aria-label", options.title);
    options.innerHTML = '<span data-icon="more"></span>';
    card.append(open, options);
    list.append(card);
  }
  $("#drawing-name").textContent = current?.name || "Untitled";
  document.title = (current ? current.name + " · " : "") + "Pixel Desk";
  renderIcons(list);
}
function decode(source) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = source;
  });
}
async function switchDrawing(id) {
  const record = records.get(id);
  if (!record || id === current?.id || busy) return;
  commitTransient();
  busy = true;
  try {
    const image = await decode(record.image);
    current = record;
    setCanvasSize(record.width, record.height);
    ctx.drawImage(image, 0, 0);
    resetHistory();
    store.set("pixel-desk:active", id);
    renderLibrary();
    saveStatus("Saved locally");
  } catch {
    notify("This drawing could not be opened.");
  } finally {
    busy = false;
  }
}
function startDrawing(name = "Untitled", width = 720, height = 480, image) {
  commitTransient();
  current = { id: newId(), name };
  setCanvasSize(width, height);
  paintBackground("#ffffff");
  if (image) ctx.drawImage(image, 0, 0, width, height);
  resetHistory();
  persist();
}
function paintBackground(color = background) {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, art.width, art.height);
}
function setCanvasSize(width, height) {
  art.width = overlay.width = width;
  art.height = overlay.height = height;
  $("#dimensions").textContent = width + " × " + height + " px";
  if (autoFit) fitCanvas();
  else updateZoom();
}
function fitCanvas() {
  autoFit = true;
  const pad = window.innerWidth <= 670 ? 31 : 53;
  zoom = Math.max(.05, Math.min(1, (viewport.clientWidth - pad) / art.width, (viewport.clientHeight - pad) / art.height));
  updateZoom();
}
function updateZoom() {
  const width = Math.max(1, Math.round(art.width * zoom));
  const height = Math.max(1, Math.round(art.height * zoom));
  sheet.style.width = width + "px";
  sheet.style.height = height + "px";
  $("#stage-content").style.width = width + (window.innerWidth <= 670 ? 30 : 52) + "px";
  $("#stage-content").style.height = height + (window.innerWidth <= 670 ? 30 : 52) + "px";
  $("#zoom-label").textContent = Math.round(zoom * 100) + "%";
  sheet.style.setProperty("--pixel-size", zoom + "px");
  sheet.classList.toggle("pixel-grid", grid && zoom >= 3);
  renderRulers();
}
function changeZoom(direction, point) {
  const levels = [.05,.125,.25,.5,.75,1,1.5,2,3,4,6,8,12,16];
  const target = direction > 0 ? levels.find(value => value > zoom + .001) : levels.findLast(value => value < zoom - .001);
  if (!target) return;
  const rect = viewport.getBoundingClientRect();
  autoFit = false;
  zoom = target;
  updateZoom();
  if (point) {
    const after = sheet.getBoundingClientRect();
    viewport.scrollLeft += after.left + point.x * zoom - rect.left - rect.width / 2;
    viewport.scrollTop += after.top + point.y * zoom - rect.top - rect.height / 2;
  }
}
function renderRulers() {
  const rect = sheet.getBoundingClientRect();
  for (const [axis, origin, length, pixels, prop] of [
    ["x", rect.left, art.width, viewport.clientWidth, "left"], ["y", rect.top, art.height, viewport.clientHeight, "top"],
  ]) {
    const ruler = $(".ruler-" + axis);
    const start = origin - ruler.getBoundingClientRect()[prop];
    const step = [5,10,20,50,100,200,500,1000].find(value => value * zoom >= 48) || 1000;
    ruler.replaceChildren();
    for (let n = 0; n <= length; n += step) {
      const offset = start + n * zoom;
      if (offset < 0 || offset > pixels - 12) continue;
      const label = document.createElement("span");
      label.textContent = n;
      label.style[prop] = offset + 2 + "px";
      ruler.append(label);
    }
  }
}
function pointFor(event, clamp = true) {
  const bounds = art.getBoundingClientRect();
  const x = Math.floor((event.clientX - bounds.left) * art.width / bounds.width);
  const y = Math.floor((event.clientY - bounds.top) * art.height / bounds.height);
  return clamp ? { x: Math.max(0, Math.min(art.width - 1, x)), y: Math.max(0, Math.min(art.height - 1, y)) } : { x, y };
}
function colorsFor(button) {
  return button === 2 ? [background, foreground] : [foreground, background];
}
function updateColors() {
  $("#foreground").style.setProperty("--swatch", foreground);
  $("#background").style.setProperty("--swatch", background);
}
function setColor(color, secondary = false) {
  if (secondary) background = color;
  else foreground = color;
  updateColors();
}
function rgba(color) {
  return [parseInt(color.slice(1, 3), 16), parseInt(color.slice(3, 5), 16), parseInt(color.slice(5, 7), 16), 255];
}
function flood(point, color) {
  const image = capture();
  const { data, width, height } = image;
  const offset = (point.y * width + point.x) * 4;
  const target = data.slice(offset, offset + 4);
  const replacement = rgba(color);
  if (replacement.every((value, index) => value === target[index])) return false;
  const matches = index => data[index] === target[0] && data[index + 1] === target[1] && data[index + 2] === target[2] && data[index + 3] === target[3];
  const stack = [point.y * width + point.x];
  while (stack.length) {
    const pixel = stack.pop();
    const row = Math.floor(pixel / width) * width;
    if (!matches(pixel * 4)) continue;
    let start = pixel;
    while (start > row && matches((start - 1) * 4)) start--;
    let above = false;
    let below = false;
    for (let i = start; i < row + width && matches(i * 4); i++) {
      data.set(replacement, i * 4);
      const hasAbove = row > 0 && matches((i - width) * 4);
      const hasBelow = row < (height - 1) * width && matches((i + width) * 4);
      if (hasAbove && !above) stack.push(i - width);
      if (hasBelow && !below) stack.push(i + width);
      above = hasAbove;
      below = hasBelow;
    }
  }
  checkpoint();
  ctx.putImageData(image, 0, 0);
  return true;
}
function stamp(context, x, y, style) {
  const { size, color, kind, tip } = style;
  context.fillStyle = color;
  if (kind === "spray") {
    for (let i = 0; i < Math.max(5, size); i++) {
      const angle = Math.random() * Math.PI * 2;
      const distance = Math.sqrt(Math.random()) * size / 2;
      context.fillRect(Math.round(x + Math.cos(angle) * distance), Math.round(y + Math.sin(angle) * distance), 1, 1);
    }
  } else if (size === 1 || kind === "eraser" || tip === "square") {
    context.fillRect(x - Math.floor(size / 2), y - Math.floor(size / 2), size, size);
  } else {
    context.beginPath();
    context.ellipse(x + .5, y + .5, size / 2, tip === "diagonal" ? Math.max(1, size / 6) : size / 2, -Math.PI / 4, 0, Math.PI * 2);
    context.fill();
  }
}
function strokePixels(context, start, end, style) {
  let { x, y } = start;
  const dx = Math.abs(end.x - x);
  const dy = -Math.abs(end.y - y);
  const sx = x < end.x ? 1 : -1;
  const sy = y < end.y ? 1 : -1;
  let error = dx + dy;
  let index = 0;
  while (true) {
    if (style.kind !== "spray" || index % Math.max(2, Math.round(style.size / 5)) === 0) stamp(context, x, y, style);
    if (x === end.x && y === end.y) break;
    const double = 2 * error;
    if (double >= dy) { error += dy; x += sx; }
    if (double <= dx) { error += dx; y += sy; }
    index++;
  }
}
function bounds(a, b) {
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x) + 1, h: Math.abs(a.y - b.y) + 1 };
}
function constrain(start, end, kind) {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  if (kind === "line" || kind === "curve") {
    const angle = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * Math.PI / 4;
    const radius = Math.hypot(dx, dy);
    return { x: Math.round(start.x + Math.cos(angle) * radius), y: Math.round(start.y + Math.sin(angle) * radius) };
  }
  const side = Math.max(Math.abs(dx), Math.abs(dy));
  return { x: start.x + Math.sign(dx || 1) * side, y: start.y + Math.sign(dy || 1) * side };
}
function drawShape(context, spec, end, controls = []) {
  const { kind, start, color, reverse, size, fill } = spec;
  const line = kind === "line" || kind === "curve";
  if (line && !controls.length) {
    strokePixels(context, start, end, { size, color, kind: "pencil", tip: "round" });
    return;
  }
  context.save();
  context.strokeStyle = color;
  context.fillStyle = fill === "both" ? reverse : color;
  context.lineWidth = size;
  context.lineJoin = "round";
  context.lineCap = "round";
  const { x, y, w, h } = bounds(start, end);
  const offset = size % 2 ? .5 : 0;
  context.beginPath();
  if (kind === "curve") {
    context.moveTo(start.x + .5, start.y + .5);
    context.bezierCurveTo(controls[0].x, controls[0].y, controls[1]?.x ?? controls[0].x, controls[1]?.y ?? controls[0].y, end.x + .5, end.y + .5);
  } else if (kind === "polygon") {
    const points = [...spec.points, end];
    context.moveTo(points[0].x + offset, points[0].y + offset);
    for (const p of points.slice(1)) context.lineTo(p.x + offset, p.y + offset);
    if (points.length > 2) context.closePath();
  } else if (kind === "ellipse") {
    context.ellipse(x + w / 2, y + h / 2, Math.max(.5, (w - 1) / 2), Math.max(.5, (h - 1) / 2), 0, 0, Math.PI * 2);
  } else if (kind === "rounded") {
    context.roundRect(x + offset, y + offset, w - 1, h - 1, Math.min(12, (w - 1) / 3, (h - 1) / 3));
  } else {
    context.rect(x + offset, y + offset, w - 1, h - 1);
  }
  if (!line && fill !== "outline") context.fill();
  if (line || fill !== "solid") context.stroke();
  context.restore();
}
function makeCanvas(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}
function pathPolygon(context, points, x = 0, y = 0) {
  context.beginPath();
  context.moveTo(points[0].x - x, points[0].y - y);
  for (const point of points.slice(1)) context.lineTo(point.x - x, point.y - y);
  context.closePath();
}
function makeSelection(rect, points) {
  const image = makeCanvas(rect.w, rect.h);
  const dest = image.getContext("2d");
  if (points) {
    pathPolygon(dest, points, rect.x, rect.y);
    dest.clip();
  }
  dest.drawImage(art, rect.x, rect.y, rect.w, rect.h, 0, 0, rect.w, rect.h);
  if ($("#selection-mode").value === "transparent") {
    const pixels = dest.getImageData(0, 0, rect.w, rect.h);
    const [r, g, b] = rgba(background);
    for (let i = 0; i < pixels.data.length; i += 4) {
      if (pixels.data[i] === r && pixels.data[i + 1] === g && pixels.data[i + 2] === b) pixels.data[i + 3] = 0;
    }
    dest.putImageData(pixels, 0, 0);
  }
  selection = { x: rect.x, y: rect.y, image, original: rect, points, erase: background };
  updateHistoryButtons();
  redrawPreview();
}
function deleteOriginal(context, item) {
  if (!item.original) return;
  const { x, y, w, h } = item.original;
  context.save();
  if (item.points) {
    pathPolygon(context, item.points);
    context.clip();
  }
  context.fillStyle = item.erase;
  context.fillRect(x, y, w, h);
  context.restore();
}
function selectionMoved(item) {
  return !item.original || item.x !== item.original.x || item.y !== item.original.y || item.changed;
}
function commitSelection() {
  if (!selection) return;
  const item = selection;
  selection = null;
  if (selectionMoved(item)) {
    checkpoint();
    deleteOriginal(ctx, item);
    ctx.drawImage(item.image, item.x, item.y);
    persist();
  }
  redrawPreview();
  updateHistoryButtons();
}
function deleteSelection() {
  if (!selection) return;
  if (selection.original) {
    checkpoint();
    deleteOriginal(ctx, selection);
    persist();
  }
  selection = null;
  redrawPreview();
  updateHistoryButtons();
}
function dashRect({ x, y, w, h }) {
  preview.save();
  preview.lineWidth = 1;
  preview.strokeStyle = "#ffffff";
  preview.strokeRect(x + .5, y + .5, w - 1, h - 1);
  preview.strokeStyle = "#23193b";
  preview.setLineDash([3, 3]);
  preview.strokeRect(x + .5, y + .5, w - 1, h - 1);
  preview.restore();
}
function redrawPreview() {
  preview.clearRect(0, 0, overlay.width, overlay.height);
  if (selection) {
    const { x, y, image } = selection;
    if (selectionMoved(selection)) {
      deleteOriginal(preview, selection);
      preview.drawImage(image, x, y);
    }
    dashRect({ x, y, w: image.width, h: image.height });
  }
  if (curve) drawShape(preview, curve, curve.end, curve.preview ? [...curve.controls, curve.preview] : curve.controls);
  if (polygon?.points.length) drawShape(preview, polygon, polygon.hover || polygon.points[polygon.points.length - 1]);
  if (!gesture) return;
  const { kind, start, end, points } = gesture;
  if (kind === "select" || kind === "text") dashRect(bounds(start, end));
  if (kind === "lasso" && points.length > 1) {
    preview.save();
    preview.strokeStyle = "#32264b";
    preview.setLineDash([3, 3]);
    pathPolygon(preview, points);
    preview.stroke();
    preview.restore();
  }
  if (shapes.has(kind) && kind !== "polygon" && kind !== "curve-bend") drawShape(preview, gesture, end);
}
function commitCurve() {
  if (!curve) return;
  const item = curve;
  curve = null;
  checkpoint();
  drawShape(ctx, item, item.end, item.controls);
  redrawPreview();
  persist();
}
function finishPolygon() {
  if (!polygon) return;
  const item = polygon;
  polygon = null;
  if (item.points.length >= 2) {
    checkpoint();
    drawShape(ctx, { ...item, points: item.points.slice(0, -1) }, item.points[item.points.length - 1]);
    persist();
  }
  redrawPreview();
  updateHistoryButtons();
}
function showTextSettings(rect) {
  showModal("Text", `
    <div class="field"><label for="paint-text">Text</label><textarea id="paint-text" name="text" rows="4" required></textarea></div>
    <div class="fields">
      <div class="field"><label for="text-font">Font</label><select id="text-font" name="font"><option value="sans-serif">Sans serif</option><option value="serif">Serif</option><option value="monospace">Monospace</option><option value="Verdana">Verdana</option><option value="Georgia">Georgia</option></select></div>
      <div class="field"><label for="text-size">Size in pixels</label><input id="text-size" name="size" type="number" min="4" max="512" value="24" required></div>
    </div>
    <div class="theme-row"><label><input name="bold" type="checkbox"> Bold</label><label><input name="italic" type="checkbox"> Italic</label><label><input name="opaque" type="checkbox"> Use secondary background</label></div>`,
  { label: "Place text", onSubmit: values => {
    const size = Number(values.get("size"));
    const lines = values.get("text").split("\n");
    const lineHeight = Math.ceil(size * 1.15);
    checkpoint();
    ctx.save();
    ctx.textBaseline = "top";
    ctx.font = (values.has("italic") ? "italic " : "") + (values.has("bold") ? "bold " : "") + size + "px " + values.get("font");
    if (values.has("opaque")) {
      ctx.fillStyle = background;
      const widest = Math.max(...lines.map(line => ctx.measureText(line).width));
      ctx.fillRect(rect.x, rect.y, Math.max(rect.w, widest), Math.max(rect.h, lines.length * lineHeight));
    }
    ctx.fillStyle = foreground;
    lines.forEach((line, index) => ctx.fillText(line, rect.x, rect.y + index * lineHeight));
    ctx.restore();
    persist();
  } });
}
function commitTransient() {
  if (gesture) endGesture();
  commitSelection();
  commitCurve();
  finishPolygon();
}
function cancelTransient() {
  if (gesture) {
    clearInterval(gesture.timer);
    if (gesture.before) applySnapshot(gesture.before);
    gesture = null;
  }
  selection = curve = polygon = null;
  redrawPreview();
  updateHistoryButtons();
}
function dragPoint(event, spec) {
  const p = pointFor(event);
  return event.shiftKey && shapes.has(spec.kind) ? constrain(spec.start, p, spec.kind) : p;
}
function beginGesture(event) {
  if (!ready || busy || !current || gesture || ![0, 2].includes(event.button)) return;
  event.preventDefault();
  art.focus({ preventScroll: true });
  const start = pointFor(event);
  const [color, reverse] = colorsFor(event.button);
  const size = sizes[tool] || 1;
  if (tool === "magnifier") { changeZoom(event.button === 2 ? -1 : 1, start); return; }
  if (tool === "picker") {
    const pixel = ctx.getImageData(start.x, start.y, 1, 1).data;
    setColor("#" + Array.from(pixel.slice(0, 3), n => n.toString(16).padStart(2, "0")).join(""), event.button === 2);
    return;
  }
  if (tool === "polygon") {
    const nearStart = polygon?.points.length >= 3 && Math.hypot(start.x - polygon.start.x, start.y - polygon.start.y) <= Math.max(2, 7 / zoom);
    if (event.button === 2 || nearStart || event.detail > 1) { finishPolygon(); return; }
    if (!polygon) polygon = { kind: tool, start, color, reverse, size, fill: $("#shape-fill").value, points: [] };
    polygon.points.push(start);
    polygon.hover = start;
    redrawPreview();
    updateHistoryButtons();
    return;
  }
  if (tool === "fill") {
    commitSelection();
    if (flood(start, color)) persist();
    return;
  }
  art.setPointerCapture(event.pointerId);
  if (tool === "hand" || event.altKey) {
    gesture = { kind: "pan", pointer: event.pointerId, x: event.clientX, y: event.clientY, left: viewport.scrollLeft, top: viewport.scrollTop };
    return;
  }
  if (selection && ["select", "lasso"].includes(tool)) {
    const { x, y, image } = selection;
    if (start.x >= x && start.x < x + image.width && start.y >= y && start.y < y + image.height) {
      gesture = { kind: "move-selection", pointer: event.pointerId, start, x, y };
      return;
    }
  }
  commitSelection();
  if (curve && tool === "curve") {
    gesture = { kind: "curve-bend", pointer: event.pointerId, start };
    curve.preview = start;
    redrawPreview();
    return;
  }
  gesture = {
    kind: tool, pointer: event.pointerId, start, end: start, points: [start], size,
    color: tool === "eraser" ? reverse : color, reverse, tip: $("#brush-tip").value, fill: $("#shape-fill").value,
  };
  if (brushTools.has(tool)) {
    gesture.before = capture();
    stamp(ctx, start.x, start.y, gesture);
    if (tool === "spray") gesture.timer = setInterval(() => {
      if (gesture?.kind === "spray") stamp(ctx, gesture.end.x, gesture.end.y, gesture);
    }, 48);
  }
}
function moveGesture(event) {
  const point = pointFor(event);
  $("#coordinates").textContent = point.x + ", " + point.y;
  if (!gesture || gesture.pointer !== event.pointerId) {
    if (polygon) { polygon.hover = point; redrawPreview(); }
    return;
  }
  if (gesture.kind === "pan") {
    viewport.scrollLeft = gesture.left + gesture.x - event.clientX;
    viewport.scrollTop = gesture.top + gesture.y - event.clientY;
    return;
  }
  if (gesture.kind === "move-selection") {
    const loose = pointFor(event, false);
    selection.x = gesture.x + loose.x - gesture.start.x;
    selection.y = gesture.y + loose.y - gesture.start.y;
    redrawPreview();
    return;
  }
  if (gesture.kind === "curve-bend") {
    curve.preview = point;
    redrawPreview();
    return;
  }
  const previous = gesture.end;
  gesture.end = dragPoint(event, gesture);
  if (previous.x === gesture.end.x && previous.y === gesture.end.y) return;
  if (gesture.kind === "lasso") gesture.points.push(gesture.end);
  if (brushTools.has(gesture.kind)) strokePixels(ctx, previous, gesture.end, gesture);
  else redrawPreview();
}
function endGesture(event) {
  if (!gesture || (event && event.pointerId !== gesture.pointer)) return;
  if (event) moveGesture(event);
  const item = gesture;
  gesture = null;
  clearInterval(item.timer);
  const { kind, start, end, points, before } = item;
  if (brushTools.has(kind)) {
    checkpoint(before);
    persist();
  } else if (kind === "curve-bend") {
    curve.controls.push(curve.preview || item.start);
    curve.preview = null;
    if (curve.controls.length === 2) commitCurve();
  } else if (kind === "curve") {
    curve = { ...item, controls: [] };
  } else if (shapes.has(kind)) {
    checkpoint();
    drawShape(ctx, item, end);
    persist();
  } else if (kind === "select" && (start.x !== end.x || start.y !== end.y)) {
    makeSelection(bounds(start, end));
  } else if (kind === "lasso" && points.length >= 3) {
    let extrema = { x: start.x, y: start.y, right: start.x, bottom: start.y };
    for (const p of points) {
      extrema = { x: Math.min(extrema.x, p.x), y: Math.min(extrema.y, p.y), right: Math.max(extrema.right, p.x), bottom: Math.max(extrema.bottom, p.y) };
    }
    makeSelection(bounds(extrema, { x: extrema.right, y: extrema.bottom }), points);
  } else if (kind === "text") {
    showTextSettings(bounds(start, end));
  }
  redrawPreview();
  updateHistoryButtons();
}
function setTool(name) {
  if (name !== tool) commitTransient();
  tool = name;
  const label = tools.find(item => item[0] === name)[1];
  for (const button of $("#tools").children) button.setAttribute("aria-pressed", String(button.dataset.tool === name));
  art.style.cursor = name === "hand" ? "grab" : name === "text" ? "text" : name === "magnifier" ? "zoom-in" : "crosshair";
  $("#size").value = String(sizes[name] || 1);
  $("#shape-setting").hidden = !["rectangle", "rounded", "ellipse", "polygon"].includes(name);
  $("#size-setting").hidden = !shapes.has(name) && !brushTools.has(name);
  $("#selection-setting").hidden = !["select", "lasso"].includes(name);
  $("#brush-setting").hidden = name !== "brush";
  const hints = { polygon: "Click points. Click the first point or press Enter to finish.", curve: "Drag a line, then drag two control points.", fill: "Click a region to fill it.", picker: "Click to sample a color.", select: "Drag to select, then drag the selection to move it.", lasso: "Trace around the area you want to select.", magnifier: "Left-click to zoom in, right-click to zoom out.", hand: "Drag to move around the canvas.", text: "Click or drag to place text." };
  $("#tool-hint").textContent = hints[name] || label + " · Right-click uses the secondary color";
}
async function copySelection(cut = false) {
  if (!selection) {
    setTool("select");
    makeSelection({ x: 0, y: 0, w: art.width, h: art.height });
  }
  copied = selection.image;
  if (cut) deleteSelection();
  if (navigator.clipboard?.write && window.ClipboardItem) {
    try {
      const blob = new Promise(resolve => copied.toBlob(resolve, "image/png"));
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
    } catch {}
  }
  notify(cut ? "Cut to clipboard." : "Copied to clipboard.");
}
function pasteImage(image) {
  setTool("select");
  commitSelection();
  const width = Math.min(maxSide, image.naturalWidth || image.width);
  const height = Math.min(maxSide, image.naturalHeight || image.height);
  const canvas = makeCanvas(width, height);
  canvas.getContext("2d").drawImage(image, 0, 0, width, height);
  if (width > art.width || height > art.height) resizeCanvas(Math.max(width, art.width), Math.max(height, art.height));
  selection = { x: 0, y: 0, image: canvas, erase: background };
  redrawPreview();
  updateHistoryButtons();
}
async function pasteClipboard() {
  if (navigator.clipboard?.read) {
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const type = item.types.find(value => value.startsWith("image/"));
        if (type) { await readImage(await item.getType(type), pasteImage); return; }
      }
    } catch {}
  }
  if (copied) pasteImage(copied);
  else notify("Copy an image or use the system paste shortcut.");
}
async function readImage(file, callback) {
  const url = URL.createObjectURL(file);
  try { callback(await decode(url)); }
  catch { notify("This image format could not be opened."); }
  finally { URL.revokeObjectURL(url); }
}
function resizeCanvas(width, height, scale = false) {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width > maxSide || height > maxSide) {
    notify("Canvas sides must be between 1 and " + maxSide + " pixels.");
    return;
  }
  if (width === art.width && height === art.height) return;
  commitTransient();
  checkpoint();
  const snapshot = makeCanvas(art.width, art.height);
  snapshot.getContext("2d").drawImage(art, 0, 0);
  setCanvasSize(width, height);
  paintBackground();
  ctx.imageSmoothingEnabled = false;
  if (scale) ctx.drawImage(snapshot, 0, 0, width, height);
  else ctx.drawImage(snapshot, 0, 0);
  persist();
}
function transformPixels(operation) {
  if (selection) {
    const modified = transformed(selection.image, operation);
    selection = { ...selection, image: modified, changed: true };
    redrawPreview();
    return;
  }
  commitTransient();
  checkpoint();
  const image = transformed(art, operation);
  setCanvasSize(image.width, image.height);
  ctx.drawImage(image, 0, 0);
  persist();
}
function transformed(input, operation) {
  const rotated = ["rotate-right", "rotate-left"].includes(operation);
  const image = makeCanvas(rotated ? input.height : input.width, rotated ? input.width : input.height);
  const dest = image.getContext("2d");
  if (operation === "flip-horizontal") { dest.translate(image.width, 0); dest.scale(-1, 1); }
  if (operation === "flip-vertical") { dest.translate(0, image.height); dest.scale(1, -1); }
  if (operation === "rotate-right") { dest.translate(image.width, 0); dest.rotate(Math.PI / 2); }
  if (operation === "rotate-left") { dest.translate(0, image.height); dest.rotate(-Math.PI / 2); }
  dest.drawImage(input, 0, 0);
  if (operation === "invert") {
    const pixels = dest.getImageData(0, 0, image.width, image.height);
    for (let offset = 0; offset < pixels.data.length; offset += 4) {
      for (let channel = 0; channel < 3; channel++) pixels.data[offset + channel] = 255 - pixels.data[offset + channel];
    }
    dest.putImageData(pixels, 0, 0);
  }
  return image;
}
function cropSelection() {
  if (!selection) { notify("Make a selection first."); return; }
  const { image } = selection;
  selection = null;
  checkpoint();
  setCanvasSize(image.width, image.height);
  paintBackground();
  ctx.drawImage(image, 0, 0);
  persist();
}
function dismissMenu() {
  if (menuAnchor) menuAnchor.setAttribute("aria-expanded", "false");
  menuAnchor = null;
  $("#menu-popup").hidden = true;
}
function showMenu(anchor, items) {
  const same = menuAnchor === anchor;
  dismissMenu();
  if (same) return;
  menuAnchor = anchor;
  const popup = $("#menu-popup");
  popup.replaceChildren();
  for (const [label, action, shortcut, disabled] of items) {
    if (!label) { popup.append(document.createElement("hr")); continue; }
    const button = document.createElement("button");
    button.type = "button";
    button.disabled = Boolean(disabled);
    const name = document.createElement("span");
    name.textContent = label;
    button.append(name);
    if (shortcut) {
      const key = document.createElement("kbd");
      key.textContent = shortcut;
      button.append(key);
    }
    button.addEventListener("click", () => { dismissMenu(); action(); });
    popup.append(button);
  }
  popup.hidden = false;
  anchor.setAttribute("aria-expanded", "true");
  const rect = anchor.getBoundingClientRect();
  popup.style.left = Math.max(4, Math.min(rect.left, innerWidth - popup.offsetWidth - 5)) + "px";
  popup.style.top = (rect.bottom + popup.offsetHeight < innerHeight ? rect.bottom + 3 : Math.max(4, rect.top - popup.offsetHeight - 3)) + "px";
}
function showModal(title, body, options = {}) {
  dismissMenu();
  $("#modal-title").textContent = title;
  $("#modal-body").innerHTML = body;
  const actions = $("#modal-actions");
  actions.replaceChildren();
  if (options.onSubmit) {
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.className = "button";
    cancel.textContent = "Cancel";
    cancel.onclick = () => modal.close();
    const submit = document.createElement("button");
    submit.type = "submit";
    submit.className = "button " + (options.danger ? "danger" : "primary");
    submit.textContent = options.label || "Apply";
    actions.append(cancel, submit);
  }
  $("#modal-form").onsubmit = event => {
    event.preventDefault();
    if (!options.onSubmit) return;
    const values = new FormData(event.currentTarget);
    modal.close();
    options.onSubmit(values);
  };
  renderIcons(modal);
  if (!modal.open) modal.showModal();
}
function drawingName(value) { return value.trim().slice(0, 80) || "Untitled"; }
function dimensionsModal(create) {
  showModal(create ? "New drawing" : "Resize canvas", `
    ${create ? '<div class="field"><label for="new-name">Drawing name</label><input id="new-name" maxlength="80" name="name" value="Untitled"></div>' : ""}
    <div class="fields">
      <div class="field"><label for="canvas-width">Width (px)</label><input type="number" id="canvas-width" name="width" min="1" max="${maxSide}" value="${create ? 720 : art.width}" required></div>
      <div class="field"><label for="canvas-height">Height (px)</label><input type="number" id="canvas-height" name="height" min="1" max="${maxSide}" value="${create ? 480 : art.height}" required></div>
    </div>${create ? "" : '<label><input type="checkbox" name="scale"> Scale the drawing to fit the new canvas</label>'}`,
  { label: create ? "Create drawing" : "Resize canvas", onSubmit: values => {
    const width = Number(values.get("width"));
    const height = Number(values.get("height"));
    if (create) startDrawing(drawingName(values.get("name")), width, height);
    else resizeCanvas(width, height, values.has("scale"));
  } });
  if (create) $("#new-name").select();
}
function renameDrawing(id = current?.id) {
  const record = records.get(id);
  if (!record) return;
  showModal("Rename drawing", '<div class="field"><label for="rename">Drawing name</label><input id="rename" maxlength="80" name="name" required></div>', { label: "Rename", onSubmit: values => {
    const name = drawingName(values.get("name"));
    if (current?.id === id) {
      current = { ...current, name };
      persist({ metadataOnly: true });
    } else {
      const modified = { ...records.get(id), name, updated: revision() };
      records.set(id, modified);
      void store.write(modified).then(saved => { if (!saved) notify("The name could not be saved."); });
      renderLibrary();
    }
  } });
  $("#rename").value = record.name;
  $("#rename").select();
}
function duplicateDrawing(id = current?.id) {
  if (id === current?.id) commitTransient();
  const record = records.get(id);
  if (!record) return;
  const copy = { ...record, id: newId(), name: record.name.slice(0, 73) + " copy", updated: revision() };
  records.set(copy.id, copy);
  void store.write(copy).then(saved => { if (!saved) notify("The copy could not be saved."); });
  void switchDrawing(copy.id);
}
function removeDrawing(id) {
  const record = records.get(id);
  if (!record) return;
  showModal("Delete drawing?", "<p>This permanently deletes the drawing from this device.</p>", { danger: true, label: "Delete drawing", onSubmit: async () => {
    if (id === current?.id) cancelTransient();
    const saved = await store.write({ id, deleted: true, updated: revision() });
    if (!saved) { notify("The drawing could not be deleted."); return; }
    records.delete(id);
    if (current?.id === id) {
      current = undefined;
      const next = [...records.values()].sort((a, b) => b.updated - a.updated)[0];
      if (next) await switchDrawing(next.id);
      else startDrawing();
    }
    renderLibrary();
  } });
  $("#modal-body p").textContent = "“" + record.name + "” will be permanently deleted from this device.";
  $("#modal-actions button").focus();
}
function bmpBlob() {
  const { width, height, data } = capture();
  const stride = Math.ceil(width * 3 / 4) * 4;
  const buffer = new ArrayBuffer(54 + stride * height);
  const view = new DataView(buffer);
  view.setUint16(0, 0x4d42, true);
  view.setUint32(2, buffer.byteLength, true);
  view.setUint32(10, 54, true);
  view.setUint32(14, 40, true);
  view.setInt32(18, width, true);
  view.setInt32(22, height, true);
  view.setUint16(26, 1, true);
  view.setUint16(28, 24, true);
  view.setUint32(34, stride * height, true);
  const raw = new Uint8Array(buffer);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const src = (y * width + x) * 4;
      const dst = 54 + (height - y - 1) * stride + x * 3;
      const alpha = data[src + 3] / 255;
      raw[dst] = data[src + 2] * alpha + 255 * (1 - alpha);
      raw[dst + 1] = data[src + 1] * alpha + 255 * (1 - alpha);
      raw[dst + 2] = data[src] * alpha + 255 * (1 - alpha);
    }
  }
  return new Blob([buffer], { type: "image/bmp" });
}
async function saveDownload(blob, name) {
  if (!blob) { notify("The file could not be created."); return; }
  if (window.pixelDeskDesktop) {
    try {
      const response = await fetch("/__desktop/save?name=" + encodeURIComponent(name), {
        method: "POST", body: blob, headers: { "X-Pixel-Desk": window.pixelDeskDesktop },
      });
      if (!response.ok) throw new Error();
      notify("Saved to Downloads as " + await response.text());
    } catch { notify("Could not save to Downloads."); }
    return;
  }
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}
function exportDrawing() {
  commitTransient();
  showModal("Export drawing", `
    <div class="field"><label for="export-name">File name</label><input id="export-name" name="name" maxlength="120" required></div>
    <div class="field"><label for="format">Format</label><select id="format" name="format"><option value="png">PNG image</option><option value="jpeg">JPEG image</option><option value="bmp">Bitmap image (BMP)</option><option value="webp">WebP image</option></select></div>`,
  { label: "Export image", onSubmit: values => {
    const format = values.get("format");
    const name = drawingName(values.get("name")).replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_").replace(/\.(png|jpe?g|webp|bmp)$/i, "") + "." + (format === "jpeg" ? "jpg" : format);
    if (format === "bmp") void saveDownload(bmpBlob(), name);
    else {
      const canvas = format === "jpeg" ? makeCanvas(art.width, art.height) : art;
      if (format === "jpeg") {
        const dest = canvas.getContext("2d");
        dest.fillStyle = "#fff";
        dest.fillRect(0, 0, art.width, art.height);
        dest.drawImage(art, 0, 0);
      }
      canvas.toBlob(blob => {
        if (blob?.type !== "image/" + format) { notify("This browser cannot export that format."); return; }
        void saveDownload(blob, name);
      }, "image/" + format, .93);
    }
  } });
  $("#export-name").value = current.name;
  $("#export-name").select();
}
const colorFields = {
  header: "Header", "header-text": "Header text", accent: "Accent", "accent-soft": "Highlight",
  "accent-ink": "Accent text", panel: "Panels", surface: "Controls", workspace: "Workspace",
  grid: "Workspace dots", text: "Text", muted: "Secondary text", border: "Borders", paper: "Paper",
};
const presets = {
  Lavender: { header:"#29223d","header-text":"#fffaff",accent:"#7254c8","accent-soft":"#eee7ff","accent-ink":"#5335a3",panel:"#f8f6fc",surface:"#fffdff",workspace:"#e9e5f2",grid:"#c8c0d7",text:"#28223b",muted:"#6f6682",border:"#d9d1e6",paper:"#ffffff" },
  Terminal: { header:"#13241e","header-text":"#dcfbe6",accent:"#367858","accent-soft":"#d9f4e4","accent-ink":"#1b5c3c",panel:"#e9f1eb",surface:"#f6fdf8",workspace:"#d7e9dc",grid:"#aac4b2",text:"#173628",muted:"#4d6b5a",border:"#bdcfc4",paper:"#ffffff" },
  Midnight: { header:"#191824","header-text":"#fbf3ff",accent:"#8a69da","accent-soft":"#3d3155","accent-ink":"#e2cdff",panel:"#252335",surface:"#302d42",workspace:"#1f1d2b",grid:"#4a415d",text:"#f5ecff",muted:"#beb2d1",border:"#4b4462",paper:"#ffffff" },
  Peach: { header:"#43272a","header-text":"#fff6ec",accent:"#ac4c49","accent-soft":"#ffe3d9","accent-ink":"#8a302e",panel:"#fff2e9",surface:"#fffaf5",workspace:"#f1dbd0",grid:"#dabaae",text:"#42282a",muted:"#795b5a",border:"#dfc3b8",paper:"#ffffff" },
};
function normalizeTheme(value) {
  const input = value && typeof value === "object" ? value : {};
  const clean = { ...baseTheme, colors: {}, icons: {} };
  if (Object.hasOwn(presets, input.preset)) clean.preset = input.preset;
  for (const key of ["font", "mono", "css"]) {
    if (typeof input[key] === "string") clean[key] = input[key].slice(0, key === "css" ? 100000 : 300);
  }
  for (const [key, value] of Object.entries(input.colors || {})) {
    if (Object.hasOwn(colorFields, key) && /^#[0-9a-f]{6}$/i.test(value)) clean.colors[key] = value;
  }
  for (const [key, value] of Object.entries(input.icons || {})) {
    if (Object.hasOwn(icons, key) && typeof value === "string" && value.length <= 550000 && /^data:image\/(png|jpeg|webp|gif|svg\+xml|x-icon|vnd\.microsoft\.icon);base64,/i.test(value)) clean.icons[key] = value;
  }
  return clean;
}
function applyTheme(value, persistTheme = false) {
  theme = normalizeTheme(value);
  const root = document.documentElement;
  for (const [key, value] of Object.entries({ ...presets[theme.preset], ...theme.colors })) {
    root.style.setProperty("--" + key, value);
  }
  if (theme.font) root.style.setProperty("--ui-font", theme.font);
  else root.style.removeProperty("--ui-font");
  if (theme.mono) root.style.setProperty("--mono-font", theme.mono);
  else root.style.removeProperty("--mono-font");
  $("#custom-style").textContent = theme.css;
  renderIcons();
  if (persistTheme && !store.set("pixel-desk:theme", theme)) notify("The theme could not be saved. Export the JSON to keep a copy.");
}
function themeEditor() {
  let working = normalizeTheme(theme);
  showModal("Themes", `
    <div class="field"><label for="theme-preset">Preset</label><select id="theme-preset" name="preset">${Object.keys(presets).map(name => '<option>' + name + '</option>').join("")}</select></div>
    <div class="fields">
      <div class="field"><label for="theme-font">Interface font</label><input id="theme-font" name="font" placeholder="e.g. Verdana, sans-serif" maxlength="300"></div>
      <div class="field"><label for="theme-mono">Monospace font</label><input id="theme-mono" name="mono" placeholder="e.g. Consolas, monospace" maxlength="300"></div>
    </div>
    <div class="theme-colors">${Object.entries(colorFields).map(([key, label]) => '<label><input type="color" name="color-' + key + '">' + label + '</label>').join("")}</div>
    <div class="theme-row">
      <div class="field"><label for="theme-icon">Replace an icon</label><select id="theme-icon">${Object.keys(icons).map(key => '<option>' + key + '</option>').join("")}</select></div>
      <button type="button" class="button" id="icon-upload">Upload icon</button>
      <button type="button" class="button" id="icon-reset">Reset icon</button>
      <input id="icon-file" type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml,image/x-icon,image/vnd.microsoft.icon,.ico" hidden>
    </div>
    <div class="field"><label for="theme-css">Custom CSS</label><textarea id="theme-css" name="css" maxlength="100000" placeholder=".tool-grid button { border-radius: 0; }"></textarea></div>
    <div class="theme-row">
      <button type="button" class="button" id="theme-import">Import JSON</button><button type="button" class="button" id="theme-export">Export JSON</button><button type="button" class="button" id="theme-reset">Restore defaults</button>
      <input id="theme-file" type="file" accept=".json,application/json" hidden>
    </div>`,
  { label: "Save theme", onSubmit: values => applyTheme(collect(values), true) });
  function fillTheme() {
    $("#theme-preset").value = working.preset;
    $("#theme-font").value = working.font;
    $("#theme-mono").value = working.mono;
    $("#theme-css").value = working.css;
    for (const [key, value] of Object.entries({ ...presets[working.preset], ...working.colors })) {
      modal.querySelector('[name="color-' + key + '"]').value = value;
    }
  }
  function collect(values = new FormData($("#modal-form"))) {
    const preset = values.get("preset");
    const colors = {};
    for (const key of Object.keys(colorFields)) {
      const color = values.get("color-" + key);
      if (color !== presets[preset][key]) colors[key] = color;
    }
    return { ...working, preset, font: values.get("font"), mono: values.get("mono"), css: values.get("css"), colors };
  }
  fillTheme();
  $("#theme-preset").onchange = event => {
    working = { ...collect(), preset: event.target.value, colors: {} };
    fillTheme();
  };
  $("#icon-upload").onclick = () => $("#icon-file").click();
  $("#icon-reset").onclick = () => {
    delete working.icons[$("#theme-icon").value];
    notify("Icon reset. Save the theme to apply it.");
  };
  $("#icon-file").onchange = event => {
    const file = event.target.files[0];
    const key = $("#theme-icon").value;
    if (!file) return;
    event.target.value = "";
    if (file.size > 380000) { notify("Choose an icon under 380 KB."); return; }
    const reader = new FileReader();
    reader.onload = () => {
      const normalized = normalizeTheme({ icons: { [key]: reader.result } });
      if (!normalized.icons[key]) { notify("Choose a PNG, SVG, GIF, WebP, JPEG, or ICO icon."); return; }
      working.icons[key] = normalized.icons[key];
      notify("Icon ready. Save the theme to apply it.");
    };
    reader.readAsDataURL(file);
  };
  $("#theme-reset").onclick = () => { working = normalizeTheme(baseTheme); fillTheme(); };
  $("#theme-export").onclick = () => void saveDownload(new Blob([JSON.stringify(collect(), null, 2)], { type: "application/json" }), "pixel-desk-theme.json");
  $("#theme-import").onclick = () => $("#theme-file").click();
  $("#theme-file").onchange = async event => {
    const file = event.target.files[0];
    if (!file) return;
    event.target.value = "";
    try {
      if (file.size > 8000000) throw new Error();
      const imported = JSON.parse(await file.text());
      if (!imported || typeof imported !== "object" || Array.isArray(imported)) throw new Error();
      working = normalizeTheme(imported);
      fillTheme();
    } catch { notify("That theme file could not be read."); }
  };
}
function showDownloads() {
  showModal("Download Pixel Desk", `
    <p>Use Pixel Desk offline in a native desktop window. Drawings stay in the app on that device.</p>
    <div class="download-list">
      <a class="download-link" href="downloads/pixel-desk-macos.zip" download><span data-icon="download"></span><strong>macOS</strong><small>Apple silicon &amp; Intel · ZIP</small></a>
      <a class="download-link" href="downloads/pixel-desk-windows-x64.zip" download><span data-icon="download"></span><strong>Windows</strong><small>x64 · ZIP</small></a>
      <a class="download-link" href="downloads/pixel-desk-linux-amd64.deb" download><span data-icon="download"></span><strong>Linux</strong><small>Debian / Ubuntu x64 · DEB</small></a>
    </div>
    <p class="note">Desktop builds are unsigned. Windows uses Microsoft Edge WebView2. Linux uses WebKitGTK 4.1.</p>`);
}
function showHelp() {
  showModal("Keyboard shortcuts", '<dl class="shortcuts">' + [
    ["New drawing","Ctrl / ⌘ + N"],["Open image","Ctrl / ⌘ + O"],["Export image","Ctrl / ⌘ + S"],
    ["Undo / Redo","Ctrl / ⌘ + Z / Shift + Z"],["Cut / Copy / Paste","Ctrl / ⌘ + X / C / V"],
    ["Select all","Ctrl / ⌘ + A"],["Delete selection","Delete"],["Apply selection or shape","Enter"],
    ["Cancel selection or shape","Esc"],["Constrain a line or shape","Shift + drag"],
    ["Swap colors","X"],["Zoom","+/−"], ...tools.map(([, label, key]) => [label, key]),
  ].map(([label, key]) => "<dt>" + label + "</dt><dd>" + key + "</dd>").join("") + "</dl>");
}
function toggleLibrary(show = $("#library").hidden) {
  $("#library").hidden = !show;
  $(".workbench").classList.toggle("library-closed", !show);
  $("#library-toggle").setAttribute("aria-expanded", String(show));
  if (autoFit) fitCanvas();
}
function openImage(file) {
  void readImage(file, image => {
    const scale = Math.min(1, maxSide / image.naturalWidth, maxSide / image.naturalHeight);
    startDrawing(drawingName(file.name.replace(/\.[^.]+$/, "")), Math.max(1, Math.round(scale * image.naturalWidth)), Math.max(1, Math.round(scale * image.naturalHeight)), image);
  });
}
const actions = {
  new: () => dimensionsModal(true),
  open: () => $("#file-input").click(),
  rename: () => renameDrawing(),
  duplicate: () => duplicateDrawing(),
  export: exportDrawing,
  undo, redo,
  cut: () => void copySelection(true),
  copy: () => void copySelection(),
  paste: () => void pasteClipboard(),
  all: () => { setTool("select"); commitSelection(); makeSelection({ x: 0, y: 0, w: art.width, h: art.height }); },
  clear: () => { commitTransient(); checkpoint(); paintBackground(); persist(); },
  delete: deleteSelection,
  resize: () => dimensionsModal(false),
  crop: cropSelection,
  "rotate-right": () => transformPixels("rotate-right"),
  "rotate-left": () => transformPixels("rotate-left"),
  "flip-horizontal": () => transformPixels("flip-horizontal"),
  "flip-vertical": () => transformPixels("flip-vertical"),
  invert: () => transformPixels("invert"),
  fit: fitCanvas,
  "zoom-in": () => changeZoom(1),
  "zoom-out": () => changeZoom(-1),
  "zoom-reset": () => { autoFit = false; zoom = 1; updateZoom(); },
  grid: () => { grid = !grid; updateZoom(); if (grid && zoom < 3) notify("The pixel grid appears at 300% zoom or higher."); },
  rulers: () => { $(".stage").classList.toggle("no-rulers"); if (autoFit) fitCanvas(); else renderRulers(); },
  library: () => toggleLibrary(),
  themes: themeEditor,
  downloads: showDownloads,
  help: showHelp,
  foreground: () => chooseColor(false),
  background: () => chooseColor(true),
  swap: () => { [foreground, background] = [background, foreground]; updateColors(); },
  "close-modal": () => modal.close(),
};
function chooseColor(secondary) {
  colorTarget = secondary;
  const input = $("#color-input");
  input.value = secondary ? background : foreground;
  if (input.showPicker) {
    try { input.showPicker(); return; } catch {}
  }
  input.click();
}
function item(label, key, shortcut, disabled) { return [label, actions[key], shortcut, disabled]; }
menus = {
  file: () => [item("New drawing", "new", "Ctrl+N"), item("Open image…", "open", "Ctrl+O"), item("Duplicate drawing", "duplicate"), item("Rename drawing…", "rename"), [], item("Export image…", "export", "Ctrl+S")],
  edit: () => [item("Undo", "undo", "Ctrl+Z", !history.length && !selection && !curve && !polygon), item("Redo", "redo", "Ctrl+Shift+Z", !future.length), [], item("Cut", "cut", "Ctrl+X"), item("Copy", "copy", "Ctrl+C"), item("Paste", "paste", "Ctrl+V"), item("Select all", "all", "Ctrl+A"), item("Delete selection", "delete", "Delete", !selection), item("Clear drawing", "clear")],
  image: () => [item("Resize canvas…", "resize"), item("Crop to selection", "crop", "", !selection), [], item("Rotate right", "rotate-right"), item("Rotate left", "rotate-left"), item("Flip horizontally", "flip-horizontal"), item("Flip vertically", "flip-vertical"), item("Invert colors", "invert")],
  view: () => [item("Fit canvas", "fit"), item("Actual size", "zoom-reset"), item("Zoom in", "zoom-in", "+"), item("Zoom out", "zoom-out", "−"), [], item("Toggle pixel grid", "grid"), item("Toggle rulers", "rulers"), item("Toggle drawings panel", "library"), item("Keyboard shortcuts", "help")],
};
function run(action) {
  if (actions[action] && (ready || ["themes", "downloads", "help", "close-modal"].includes(action)) && !busy) actions[action]();
}
for (const [name, label, key] of tools) {
  const button = document.createElement("button");
  button.dataset.tool = name;
  button.title = label + " (" + key + ")";
  button.setAttribute("aria-label", label);
  button.innerHTML = '<span data-icon="' + name + '"></span>';
  $("#tools").append(button);
}
for (const color of palette) {
  const button = document.createElement("button");
  button.dataset.color = color;
  button.title = color + " · Right-click for secondary";
  button.setAttribute("aria-label", "Color " + color);
  button.style.setProperty("--swatch", color);
  $("#palette").append(button);
}
document.addEventListener("click", event => {
  const button = event.target.closest("button");
  if (!button) { if (!event.target.closest("#menu-popup")) dismissMenu(); return; }
  if (button.dataset.menu && ready) { showMenu(button, menus[button.dataset.menu]()); return; }
  if (button.dataset.drawingMenu) {
    const id = button.dataset.drawingMenu;
    showMenu(button, [
      ["Rename…", () => renameDrawing(id)],
      ["Duplicate", () => duplicateDrawing(id)],
      ["Delete…", () => removeDrawing(id)],
    ]);
    return;
  }
  if (button.closest("#menu-popup")) return;
  dismissMenu();
  if (button.dataset.tool && ready && !busy) setTool(button.dataset.tool);
  if (button.dataset.color) setColor(button.dataset.color);
  if (button.dataset.drawing) void switchDrawing(button.dataset.drawing);
  if (button.dataset.action) run(button.dataset.action);
});
$("#palette").addEventListener("contextmenu", event => {
  const color = event.target.closest("[data-color]")?.dataset.color;
  if (color) { event.preventDefault(); setColor(color, true); }
});
$("#color-input").addEventListener("input", event => setColor(event.target.value, colorTarget));
$("#size").addEventListener("change", event => { sizes[tool] = Number(event.target.value); });
$("#file-input").addEventListener("change", event => {
  const file = event.target.files[0];
  if (file) openImage(file);
  event.target.value = "";
});
art.addEventListener("pointerdown", beginGesture);
art.addEventListener("pointermove", moveGesture);
art.addEventListener("pointerup", endGesture);
art.addEventListener("pointercancel", () => { if (gesture) cancelTransient(); });
art.addEventListener("contextmenu", event => event.preventDefault());
art.addEventListener("pointerleave", () => { $("#coordinates").textContent = "—"; });
viewport.addEventListener("scroll", renderRulers, { passive: true });
viewport.addEventListener("wheel", event => {
  if (event.ctrlKey || event.metaKey) { event.preventDefault(); changeZoom(event.deltaY < 0 ? 1 : -1, pointFor(event)); }
}, { passive: false });
viewport.addEventListener("dragover", event => { if (event.dataTransfer.types.includes("Files")) event.preventDefault(); });
viewport.addEventListener("drop", event => {
  event.preventDefault();
  const file = event.dataTransfer.files[0];
  if (ready && !busy && file) openImage(file);
});
let sizeDrag;
const sizeHandle = $("#size-handle");
sizeHandle.addEventListener("pointerdown", event => {
  if (!ready || busy || event.button !== 0) return;
  event.preventDefault();
  sizeDrag = { x: event.clientX, y: event.clientY, w: art.width, h: art.height, pointer: event.pointerId };
  sizeHandle.setPointerCapture(event.pointerId);
});
function resizeDrag(event) {
  return {
    width: Math.min(maxSide, Math.max(1, sizeDrag.w + Math.round((event.clientX - sizeDrag.x) / zoom))),
    height: Math.min(maxSide, Math.max(1, sizeDrag.h + Math.round((event.clientY - sizeDrag.y) / zoom))),
  };
}
sizeHandle.addEventListener("pointermove", event => {
  if (sizeDrag?.pointer !== event.pointerId) return;
  const { width, height } = resizeDrag(event);
  $("#dimensions").textContent = width + " × " + height + " px";
});
sizeHandle.addEventListener("pointerup", event => {
  if (sizeDrag?.pointer !== event.pointerId) return;
  const { width, height } = resizeDrag(event);
  sizeDrag = undefined;
  resizeCanvas(width, height);
});
sizeHandle.addEventListener("pointercancel", () => {
  sizeDrag = undefined;
  $("#dimensions").textContent = art.width + " × " + art.height + " px";
});
sizeHandle.addEventListener("click", event => { if (event.detail === 0) run("resize"); });
document.addEventListener("paste", event => {
  if (!ready || busy || modal.open || event.target.matches("input,textarea,[contenteditable=true]")) return;
  const file = [...(event.clipboardData?.files || [])].find(file => file.type.startsWith("image/"));
  if (file) { event.preventDefault(); void readImage(file, pasteImage); }
  else if (copied) { event.preventDefault(); pasteImage(copied); }
});
document.addEventListener("keydown", event => {
  if (modal.open || event.target.matches("input,textarea,select,[contenteditable=true]")) return;
  if (!ready || busy) return;
  const key = event.key.toLowerCase();
  const command = event.ctrlKey || event.metaKey;
  const shortcuts = { n:"new",o:"open",s:"export",z:event.shiftKey ? "redo" : "undo",y:"redo",x:"cut",c:"copy",a:"all" };
  if (command && shortcuts[key]) {
    event.preventDefault();
    run(shortcuts[key]);
    return;
  }
  if (command || event.altKey) return;
  if (key === "escape") { dismissMenu(); cancelTransient(); return; }
  if (key === "enter" && (selection || curve || polygon) && (event.target === art || event.target === document.body)) {
    event.preventDefault();
    commitTransient();
    return;
  }
  if (selection && key.startsWith("arrow")) {
    event.preventDefault();
    const distance = event.shiftKey ? 10 : 1;
    if (key === "arrowleft") selection.x -= distance;
    if (key === "arrowright") selection.x += distance;
    if (key === "arrowup") selection.y -= distance;
    if (key === "arrowdown") selection.y += distance;
    redrawPreview();
    return;
  }
  const plain = { x:"swap", "+":"zoom-in", "=":"zoom-in", "-":"zoom-out", delete:"delete", backspace:"delete", "?":"help" };
  if (plain[key]) { event.preventDefault(); run(plain[key]); return; }
  const matched = tools.find(([, , shortcut]) => shortcut.toLowerCase() === key);
  if (matched) setTool(matched[0]);
});
if (window.ResizeObserver) {
  new ResizeObserver(() => { if (autoFit) fitCanvas(); else renderRulers(); }).observe(viewport);
} else {
  window.addEventListener("resize", () => { if (autoFit) fitCanvas(); else renderRulers(); });
}
window.addEventListener("pagehide", commitTransient);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") commitTransient();
});
async function initialize() {
  applyTheme(theme);
  if (window.pixelDeskDesktop) document.querySelector('[data-action="downloads"]').hidden = true;
  updateColors();
  setTool(tool);
  toggleLibrary(window.innerWidth > 670);
  const saved = await store.open();
  for (const record of saved) {
    records.set(record.id, record);
    saveNumber = Math.max(saveNumber, record.updated);
  }
  const selected = store.get("pixel-desk:active");
  const initial = records.get(selected) || saved.sort((a, b) => b.updated - a.updated)[0];
  if (initial) await switchDrawing(initial.id);
  if (!current) startDrawing();
  ready = true;
}
void initialize();
