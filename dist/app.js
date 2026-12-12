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
const tools = [
  ["pencil", "Pencil", "P"], ["brush", "Brush", "B"], ["spray", "Airbrush", "J"],
  ["eraser", "Eraser", "E"], ["fill", "Fill", "F"], ["picker", "Eyedropper", "I"],
  ["select", "Rectangular select", "S"], ["lasso", "Free-form select", "L"], ["text", "Text", "T"],
  ["line", "Line", "N"], ["curve", "Curve", "C"], ["rectangle", "Rectangle", "R"],
  ["rounded", "Rounded rectangle", "U"], ["ellipse", "Ellipse", "O"], ["polygon", "Polygon", "G"],
  ["magnifier", "Magnifier", "Z"], ["hand", "Pan", "H"],
];
const baseTheme = { preset: "Lavender", font: "", mono: "", colors: {}, spriteSheet: null, backgroundImage: null, css: "" };
let theme = baseTheme;
let themeIconURL;
let themeBackgroundURL;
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
let screenPick;
let renameEditor;
let menuAnchor;
let menus;
const records = new Map();
const sizes = { ...defaults };
const maxSide = 4096;
const maxHistory = 40 * 1024 * 1024;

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
  document.querySelector('[data-action="undo"]').disabled = !history.length && !floating && !curve && !polygon && !textEdit;
  document.querySelector('[data-action="redo"]').disabled = !future.length;
}
function capture() {
  return ctx.getImageData(0, 0, art.width, art.height);
}
function snapshot(pixels = capture(), selectionChange) {
  return { pixels, frames: current.frames, index: current.activeFrame, selectionChange };
}
function checkpoint(before = capture(), selectionChange) {
  history.push(snapshot(before, selectionChange));
  historySize += before.data.byteLength;
  while (history.length > 1 && (historySize > maxHistory || history.length > 32)) {
    historySize -= history.shift().pixels.data.byteLength;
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
function applySnapshot(image) {
  if (art.width !== image.width || art.height !== image.height) {
    clearSelection();
    setCanvasSize(image.width, image.height);
  }
  ctx.putImageData(image, 0, 0);
}
function applyHistory(item) {
  current = { ...current, frames: item.frames, activeFrame: item.index };
  applySnapshot(item.pixels);
  if (item.selectionChange && selection === item.selectionChange.from) selection = item.selectionChange.to;
  updateHistoryButtons();
  persist({ metadataOnly: true, pixelsChanged: true });
  redrawPreview();
}
function undo() {
  pauseFrames(false);
  if (floating || curve || polygon || textEdit || gesture?.kind === "move-selection") {
    cancelTransient(false);
    return;
  }
  if (!history.length) return;
  const last = history.pop();
  historySize -= last.pixels.data.byteLength;
  future.push(snapshot(undefined, reverseSelectionChange(last.selectionChange)));
  applyHistory(last);
}
function redo() {
  pauseFrames(false);
  if (!future.length) return;
  const next = future.pop();
  const before = capture();
  history.push(snapshot(before, reverseSelectionChange(next.selectionChange)));
  historySize += before.data.byteLength;
  applyHistory(next);
}
function reverseSelectionChange(change) {
  if (change) return { from: change.to, to: change.from };
}
function thumbnail(source = art) {
  const image = document.createElement("canvas");
  image.width = 96;
  image.height = 72;
  const thumb = image.getContext("2d");
  thumb.fillStyle = "#fff";
  thumb.fillRect(0, 0, 96, 72);
  const scale = Math.min(96 / source.width, 72 / source.height);
  const width = source.width * scale;
  const height = source.height * scale;
  thumb.drawImage(source, (96 - width) / 2, (72 - height) / 2, width, height);
  return image.toDataURL("image/png");
}
function persist({ metadataOnly = false, pixelsChanged = !metadataOnly } = {}) {
  if (!current) return;
  current = {
    ...current, width: art.width, height: art.height, updated: revision(),
  };
  if (!metadataOnly) current.frames = captureFrame(current);
  if (pixelsChanged) refreshCanvasPalette();
  current.thumb = current.frames[current.activeFrame].thumb || frameThumb(current, current.activeFrame);
  const record = current;
  records.set(record.id, record);
  store.set("pixel-desk:active", record.id);
  renderLibrary();
  renderTimeline();
  void drawLightbox();
  saveStatus("Saving…");
  void store.write(record).then(saved => {
    if (current?.updated !== record.updated) return;
    saveStatus(saved ? "Saved locally" : "Storage full", !saved);
    if (!saved) notify("Local storage is full. Export this drawing to keep a copy.");
  });
}
function renderLibrary() {
  if (renameEditor?.location === "card") return;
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
    size.textContent = record.width + " × " + record.height + (record.frames?.length > 1 ? " · " + record.frames.length + " frames" : "");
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
  document.title = (current ? current.name + " · " : "") + "drawing program wow";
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
  const saved = records.get(id);
  if (!saved || id === current?.id || busy) return;
  const record = frameRecord(saved);
  pauseFrames(false);
  commitTransient();
  clearSelection();
  toggleFrameGrid(false);
  busy = true;
  try {
    const image = frameAt(record.frames, record.activeFrame).image;
    const bitmap = image ? await decode(image) : null;
    current = record;
    setCanvasSize(record.width, record.height);
    paintBackground("#fff");
    if (bitmap) ctx.drawImage(bitmap, 0, 0);
    refreshCanvasPalette();
    resetHistory();
    store.set("pixel-desk:active", id);
    renderLibrary();
    renderTimeline();
    redrawPreview();
    void drawLightbox();
    saveStatus("Saved locally");
  } catch {
    notify("This drawing could not be opened.");
  } finally {
    busy = false;
  }
}
function startDrawing(name = "Untitled", width = 720, height = 480, image) {
  pauseFrames(false);
  commitTransient();
  clearSelection();
  toggleFrameGrid(false);
  current = { id: newId(), name, frames: [{ hold: 1 }], activeFrame: 0, fps: defaultSpeed };
  setCanvasSize(width, height);
  paintBackground("#fff");
  if (image) ctx.drawImage(image, 0, 0, width, height);
  resetHistory();
  persist();
}
async function startAnimation(name, width, height, frames, fps) {
  pauseFrames(false);
  commitTransient();
  clearSelection();
  toggleFrameGrid(false);
  const record = { id: newId(), name, width, height, frames, activeFrame: 0, fps };
  const bitmap = frames[0].image ? await decode(frames[0].image) : null;
  current = record;
  setCanvasSize(width, height);
  paintBackground("#fff");
  if (bitmap) ctx.drawImage(bitmap, 0, 0);
  resetHistory();
  persist({ metadataOnly: true, pixelsChanged: true });
}
function paintBackground(color = background) {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, art.width, art.height);
}
function setCanvasSize(width, height) {
  art.width = overlay.width = $("#lightbox-layer").width = width;
  art.height = overlay.height = $("#lightbox-layer").height = height;
  showDimensions(width, height);
  if (autoFit) fitCanvas();
  else updateZoom();
}
function fitCanvas() {
  autoFit = true;
  const pad = stagePadding() * 2 + 1;
  const availableWidth = Math.max(1, viewport.clientWidth - pad);
  const availableHeight = Math.max(1, viewport.clientHeight - pad);
  zoom = Math.min(availableWidth / art.width, availableHeight / art.height);
  updateZoom();
}
function stagePadding() { return parseInt(getComputedStyle($(".stage")).getPropertyValue("--stage-pad"), 10) || 19; }
function updateZoom() {
  const width = Math.max(1, Math.round(art.width * zoom));
  const height = Math.max(1, Math.round(art.height * zoom));
  sheet.style.width = width + "px";
  sheet.style.height = height + "px";
  $("#stage-content").style.width = width + stagePadding() * 2 + "px";
  $("#stage-content").style.height = height + stagePadding() * 2 + "px";
  $("#zoom-label").textContent = Math.round(zoom * 100) + "%";
  sheet.style.setProperty("--pixel-size", zoom + "px");
  sheet.classList.toggle("pixel-grid", grid && zoom >= 3);
  layoutText();
  placeSelectionClose();
  renderRulers();
}
function changeZoom(direction, point) {
  const levels = [.05,.125,.25,.5,.75,1,1.5,2,3,4,6,8,12,16];
  const presetLimit = levels.at(-1);
  let target = direction > 0 ? levels.find(value => value > zoom + .001) : levels.findLast(value => value < zoom - .001);
  if (zoom > presetLimit) {
    const limit = maxSide * presetLimit / Math.max(art.width, art.height);
    target = Math.min(limit, Math.max(presetLimit, zoom * (direction > 0 ? 1.5 : 1 / 1.5)));
  }
  if (!target || target === zoom) return;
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
    const step = [1,2,5,10,20,50,100,200,500,1000].find(value => value * zoom >= 48) || 1000;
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
  if (textEdit) {
    layoutText();
    redrawPreview();
  }
}
function setColor(color, secondary = false) {
  if (secondary) background = color;
  else foreground = color;
  updateColors();
  rememberColors(color);
}
function rgba(color) {
  return [parseInt(color.slice(1, 3), 16), parseInt(color.slice(3, 5), 16), parseInt(color.slice(5, 7), 16), 255];
}
function rgbHex(red, green, blue) {
  return "#" + [red, green, blue].map(channel => channel.toString(16).padStart(2, "0")).join("");
}
function flood(point, color) {
  if (!selectionContains(point.x, point.y)) return false;
  const image = capture();
  const { data, width, height } = image;
  const index = point.y * width + point.x;
  const target = data.slice(index * 4, index * 4 + 4);
  const replacement = rgba(color);
  const visited = new Uint8Array(Math.ceil(width * height / 8));
  const tolerance = 16;
  const matches = (x, y) => {
    if (!selectionContains(x, y)) return false;
    const pixel = y * width + x;
    if (visited[pixel >> 3] & (1 << (pixel & 7))) return false;
    const i = pixel * 4;
    return Math.abs(data[i] - target[0]) <= tolerance
      && Math.abs(data[i + 1] - target[1]) <= tolerance
      && Math.abs(data[i + 2] - target[2]) <= tolerance
      && Math.abs(data[i + 3] - target[3]) <= tolerance;
  };
  let changed = false;
  const stack = [index];
  while (stack.length) {
    const pixel = stack.pop();
    const y = Math.floor(pixel / width);
    let x = pixel % width;
    if (!matches(x, y)) continue;
    while (x > 0 && matches(x - 1, y)) x--;
    let above = false;
    let below = false;
    for (; x < width && matches(x, y); x++) {
      const at = y * width + x;
      visited[at >> 3] |= 1 << (at & 7);
      const offset = at * 4;
      if (data[offset] !== replacement[0] || data[offset + 1] !== replacement[1] || data[offset + 2] !== replacement[2] || data[offset + 3] !== replacement[3]) {
        data.set(replacement, offset);
        changed = true;
      }
      const hasAbove = y > 0 && matches(x, y - 1);
      const hasBelow = y + 1 < height && matches(x, y + 1);
      if (hasAbove && !above) stack.push(at - width);
      if (hasBelow && !below) stack.push(at + width);
      above = hasAbove;
      below = hasBelow;
    }
  }
  if (!changed) return false;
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
function redrawPreview() {
  preview.clearRect(0, 0, overlay.width, overlay.height);
  renderVectorText();
  if (playing) { placeSelectionClose(); return; }
  drawSelectionPreview();
  if (curve) masked(preview, () => drawShape(preview, curve, curve.end, curve.preview ? [...curve.controls, curve.preview] : curve.controls));
  if (polygon?.points.length) masked(preview, () => drawShape(preview, polygon, polygon.hover || polygon.points[polygon.points.length - 1]));
  if (!gesture) return;
  const { kind, start, end, points } = gesture;
  if (kind === "select" || kind === "text") dashRect(bounds(start, end));
  if (kind === "lasso" && points.length > 1) {
    const path = new Path2D();
    pathPolygon(path, points);
    drawDashed(path);
  }
  if (shapes.has(kind) && kind !== "polygon") masked(preview, () => drawShape(preview, gesture, end));
}
function commitCurve() {
  if (!curve) return;
  const item = curve;
  curve = null;
  checkpoint();
  masked(ctx, () => drawShape(ctx, item, item.end, item.controls));
  rememberColors(item.color);
  redrawPreview();
  persist();
}
function finishPolygon() {
  if (!polygon) return;
  const item = polygon;
  polygon = null;
  if (item.points.length >= 2) {
    checkpoint();
    masked(ctx, () => drawShape(ctx, { ...item, points: item.points.slice(0, -1) }, item.points[item.points.length - 1]));
    rememberColors(item.color, ...(item.fill === "both" ? [item.reverse] : []));
    persist();
  }
  redrawPreview();
  updateHistoryButtons();
}
function commitTransient() {
  if (gesture) endGesture();
  commitFloating();
  commitCurve();
  finishPolygon();
  commitText();
}
function cancelTransient(includeSelection = true) {
  if (gesture) {
    clearInterval(gesture.timer);
    if (gesture.before) applySnapshot(gesture.before);
    gesture = null;
  }
  floating = curve = polygon = null;
  if (includeSelection) selection = null;
  if (textEdit) cancelText();
  redrawPreview();
  updateHistoryButtons();
}
function dragPoint(event, spec) {
  const p = pointFor(event);
  return event.shiftKey && shapes.has(spec.kind) ? constrain(spec.start, p, spec.kind) : p;
}
function beginGesture(event) {
  if (!ready || busy || !current || gesture || sizeDrag || playing || ![0, 2].includes(event.button)) return;
  event.preventDefault();
  art.focus({ preventScroll: true });
  const start = pointFor(event);
  const [color, reverse] = colorsFor(event.button);
  const size = sizes[tool] || 1;
  if (tool === "magnifier") { changeZoom(event.button === 2 ? -1 : 1, start); return; }
  if (tool === "picker") {
    const pixel = ctx.getImageData(start.x, start.y, 1, 1).data;
    setColor(rgbHex(pixel[0], pixel[1], pixel[2]), event.button === 2);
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
    commitFloating();
    if (flood(start, color)) { rememberColors(color); persist(); }
    return;
  }
  art.setPointerCapture(event.pointerId);
  if (tool === "hand" || event.altKey) {
    gesture = { kind: "pan", pointer: event.pointerId, x: event.clientX, y: event.clientY, left: viewport.scrollLeft, top: viewport.scrollTop };
    return;
  }
  if (floating && ["select", "lasso"].includes(tool)) {
    const { x, y, image } = floating;
    if (start.x >= x && start.x < x + image.width && start.y >= y && start.y < y + image.height) {
      gesture = { kind: "move-paste", pointer: event.pointerId, start, x, y };
      return;
    }
  }
  commitFloating();
  if (["select", "lasso"].includes(tool)) {
    if (selection && selectionContains(start.x, start.y)) {
      gesture = { kind: "move-selection", pointer: event.pointerId, start, source: selection, destination: selection, erase: background };
      art.style.cursor = "move";
      redrawPreview();
      return;
    }
    clearSelection();
  }
  if (tool === "text") commitText();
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
    masked(ctx, () => stamp(ctx, start.x, start.y, gesture));
    if (tool === "spray") gesture.timer = setInterval(() => {
      if (gesture?.kind === "spray") masked(ctx, () => stamp(ctx, gesture.end.x, gesture.end.y, gesture));
    }, 48);
  }
}
function moveGesture(event) {
  const point = pointFor(event);
  $("#coordinates").textContent = point.x + ", " + point.y;
  if (!gesture || gesture.pointer !== event.pointerId) {
    if (!gesture && (tool === "select" || tool === "lasso")) {
      art.style.cursor = selection && selectionContains(point.x, point.y) ? "move" : "crosshair";
    }
    if (polygon) { polygon.hover = point; redrawPreview(); }
    return;
  }
  if (gesture.kind === "pan") {
    viewport.scrollLeft = gesture.left + gesture.x - event.clientX;
    viewport.scrollTop = gesture.top + gesture.y - event.clientY;
    return;
  }
  if (gesture.kind === "move-paste") {
    const loose = pointFor(event, false);
    floating.x = gesture.x + loose.x - gesture.start.x;
    floating.y = gesture.y + loose.y - gesture.start.y;
    redrawPreview();
    return;
  }
  if (gesture.kind === "move-selection") {
    if (selection !== gesture.source) return;
    const loose = pointFor(event, false);
    const dx = loose.x - gesture.start.x;
    const dy = loose.y - gesture.start.y;
    if (dx || dy) {
      gesture.image ||= selectionPixels();
      gesture.destination = translateSelection(gesture.source, dx, dy);
    } else {
      gesture.destination = gesture.source;
    }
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
  if (brushTools.has(gesture.kind)) masked(ctx, () => strokePixels(ctx, previous, gesture.end, gesture));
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
    rememberColors(item.color);
    persist();
  } else if (kind === "move-selection" && selection === item.source) {
    if (!item.image) clearSelection();
    else if (item.destination !== item.source) {
      checkpoint(undefined, { from: item.destination, to: item.source });
      paintSelectionMove(ctx, item);
      selection = item.destination;
      persist();
    }
  } else if (kind === "curve-bend") {
    curve.controls.push(curve.preview || item.start);
    curve.preview = null;
    if (curve.controls.length === 2) commitCurve();
  } else if (kind === "curve") {
    curve = { ...item, controls: [] };
  } else if (shapes.has(kind)) {
    checkpoint();
    masked(ctx, () => drawShape(ctx, item, end));
    rememberColors(item.color, ...(kind !== "line" && item.fill === "both" ? [item.reverse] : []));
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
    beginText(bounds(start, end));
  }
  redrawPreview();
  updateHistoryButtons();
}
function setTool(name) {
  if (name !== tool) {
    screenPick?.abort();
    commitTransient();
  }
  tool = name;
  const label = tools.find(item => item[0] === name)[1];
  for (const button of $("#tools").querySelectorAll("[data-tool]")) button.setAttribute("aria-pressed", String(button.dataset.tool === name));
  art.style.cursor = name === "hand" ? "grab" : name === "text" ? "text" : name === "magnifier" ? "zoom-in" : "crosshair";
  $("#size").value = String(sizes[name] || 1);
  $("#shape-setting").hidden = !["rectangle", "rounded", "ellipse", "polygon"].includes(name);
  $("#size-setting").hidden = !shapes.has(name) && !brushTools.has(name);
  $("#selection-setting").hidden = !["select", "lasso"].includes(name);
  $("#brush-setting").hidden = name !== "brush";
  $("#text-settings").hidden = name !== "text";
  updateToolbarLayout();
  redrawPreview();
  const hints = { polygon: "Click points. Click the first point or press Enter to finish.", curve: "Drag a line, then drag two control points.", fill: "Click a region to fill it.", picker: "Click the canvas to sample. Right-click for the secondary color.", select: "Drag inside to move, or outside to select. Click or press Esc to clear.", lasso: "Trace a free-form mask. Drag inside to move it.", magnifier: "Left-click to zoom in, right-click to zoom out.", hand: "Drag to move around the canvas.", text: "Click or drag to type. Ctrl+Enter applies text." };
  const hint = $("#tool-hint");
  hint.textContent = hints[name] || label + " · Right-click uses the secondary color";
  hint.title = hint.textContent;
}
function activateTool(name, secondary = false) {
  pauseFrames(false);
  setTool(name);
  if (name === "picker") void pickScreenColor(secondary);
}
async function pickScreenColor(secondary) {
  if (screenPick) return;
  const picker = new AbortController();
  screenPick = picker;
  try {
    let color;
    if (typeof window.EyeDropper === "function") {
      try {
        ({ sRGBHex: color } = await new window.EyeDropper().open({ signal: picker.signal }));
      } catch (error) {
        if (error.name === "AbortError" || !window.pixelDeskDesktop) throw error;
      }
    }
    if (!color && window.pixelDeskDesktop) {
      const response = await fetch("/__desktop/pick-color", {
        method: "POST", signal: picker.signal, headers: { "X-Pixel-Desk": window.pixelDeskDesktop },
      });
      if (response.status === 204) return;
      if (!response.ok) throw new Error("Screen picker unavailable");
      color = await response.text();
    }
    // Chromium can return a CSS rgba() value for desktop pixels with an incidental alpha channel.
    const rgb = /^rgba?\(\s*(\d{1,3})[,\s]+(\d{1,3})[,\s]+(\d{1,3})(?:\s*[,/]\s*[\d.]+)?\s*\)$/i.exec(color);
    if (rgb) {
      const [r, g, b] = rgb.slice(1).map(Number);
      if (Math.max(r, g, b) <= 255) color = rgbHex(r, g, b);
    }
    if (!/^#[\da-f]{6}$/i.test(color)) throw new Error("Screen picker unavailable");
    if (!picker.signal.aborted) setColor(color.toLowerCase(), secondary);
  } catch (error) {
    if (!picker.signal.aborted && error.name !== "AbortError") notify("Screen picking is unavailable here. You can still sample the canvas.");
  } finally {
    if (screenPick === picker) screenPick = null;
  }
}
async function copySelection(cut = false) {
  pauseFrames(false);
  commitTransient();
  copied = selectionPixels();
  if (cut) {
    checkpoint();
    masked(ctx, () => paintBackground());
    persist();
  }
  if (navigator.clipboard?.write && window.ClipboardItem) {
    try {
      const image = copied;
      const blob = new Promise(resolve => image.toBlob(resolve, "image/png"));
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
    } catch {}
  }
  notify(cut ? "Cut to clipboard." : "Copied to clipboard.");
}
async function pasteImage(image) {
  pauseFrames(false);
  setTool("select");
  commitFloating();
  const width = Math.min(maxSide, image.naturalWidth || image.width);
  const height = Math.min(maxSide, image.naturalHeight || image.height);
  const canvas = makeCanvas(width, height);
  canvas.getContext("2d").drawImage(image, 0, 0, width, height);
  if (!selection && (width > art.width || height > art.height)) await resizeCanvas(Math.max(width, art.width), Math.max(height, art.height));
  floating = { x: selection?.x || 0, y: selection?.y || 0, image: canvas };
  redrawPreview();
  updateHistoryButtons();
  art.focus({ preventScroll: true });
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
  if (copied) void pasteImage(copied);
  else notify("Copy an image or use the system paste shortcut.");
}
async function readImage(file, callback) {
  const url = URL.createObjectURL(file);
  try { await callback(await decode(url)); }
  catch { notify("This image format could not be opened."); }
  finally { URL.revokeObjectURL(url); }
}
async function changeDocumentGeometry(width, height, draw) {
  pauseFrames(false);
  commitTransient();
  const record = current;
  const oldWidth = art.width;
  const oldHeight = art.height;
  const result = [];
  const destination = makeCanvas(width, height);
  const output = destination.getContext("2d");
  const index = record.activeFrame;
  const before = capture();
  busy = true;
  try {
    const white = whiteImage(width, height);
    let prior = white;
    for (let i = 0; i < record.frames.length; i++) {
      const frame = record.frames[i];
      if (!frame.image) { result.push({ hold: frame.hold }); continue; }
      const bitmap = await decode(frame.image);
      output.fillStyle = "#fff";
      output.fillRect(0, 0, width, height);
      output.imageSmoothingEnabled = false;
      draw(output, bitmap, oldWidth, oldHeight);
      const image = destination.toDataURL("image/png");
      result.push(image === prior ? { hold: frame.hold } : { hold: frame.hold, image, thumb: thumbnail(destination) });
      prior = image;
    }
    const image = frameAt(result, index).image;
    const bitmap = image ? await decode(image) : null;
    checkpoint(before);
    clearSelection();
    current = { ...record, frames: result };
    setCanvasSize(width, height);
    paintBackground("#fff");
    if (bitmap) ctx.drawImage(bitmap, 0, 0);
    persist({ metadataOnly: true, pixelsChanged: true });
  } catch {
    notify("The canvas could not be updated.");
    showDimensions();
  } finally {
    busy = false;
  }
}
async function resizeCanvas(width, height, scale = false, offsetX = 0, offsetY = 0) {
  if (busy || !current) return;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width > maxSide || height > maxSide) {
    notify("Canvas sides must be between 1 and " + maxSide + " pixels.");
    showDimensions();
    return;
  }
  if (width === art.width && height === art.height) return;
  await changeDocumentGeometry(width, height, (dest, image) => {
    if (scale) dest.drawImage(image, 0, 0, width, height);
    else dest.drawImage(image, offsetX, offsetY);
  });
}
function transformPixels(operation) {
  pauseFrames(false);
  commitTransient();
  if (selection) {
    const image = transformed(selectionPixels(art, false), operation);
    const x = selection.x + Math.floor((selection.w - image.width) / 2);
    const y = selection.y + Math.floor((selection.h - image.height) / 2);
    checkpoint();
    masked(ctx, () => { paintBackground(); ctx.drawImage(image, x, y); });
    persist();
    redrawPreview();
    return;
  }
  if (["rotate-right", "rotate-left"].includes(operation)) {
    void changeDocumentGeometry(art.height, art.width, (dest, source, width, height) => {
      if (operation === "rotate-right") { dest.translate(height, 0); dest.rotate(Math.PI / 2); }
      else { dest.translate(0, width); dest.rotate(-Math.PI / 2); }
      dest.drawImage(source, 0, 0);
      dest.setTransform(1, 0, 0, 1, 0, 0);
    });
    return;
  }
  checkpoint();
  ctx.drawImage(transformed(art, operation), 0, 0);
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
  const item = selection;
  void changeDocumentGeometry(item.w, item.h, (dest, bitmap) => {
    const path = new Path2D();
    selectionPath(path, item, item.x, item.y);
    dest.save();
    dest.clip(path, "evenodd");
    dest.drawImage(bitmap, -item.x, -item.y);
    dest.restore();
  });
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
  closeColorPicker();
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
function renameDrawing(id = current?.id, location = "title") {
  if (!records.has(id) || busy) return;
  if (renameEditor?.id === id && renameEditor.location === location) {
    renameEditor.input.focus();
    return;
  }
  renameEditor?.finish(true);
  pauseFrames(false);
  commitTransient();
  const record = records.get(id);
  const button = location === "card"
    ? [...$("#drawing-list").querySelectorAll("[data-drawing]")].find(button => button.dataset.drawing === id)
    : $("#drawing-name");
  if (!button) return;
  const input = document.createElement("input");
  input.type = "text";
  input.className = "inline-name";
  input.maxLength = 80;
  input.value = record.name;
  input.setAttribute("aria-label", "Drawing name");
  if (location === "card") {
    const field = document.createElement("div");
    field.className = "drawing-open editing-name";
    field.append(button.querySelector("img"), input);
    button.replaceWith(field);
  } else {
    button.hidden = true;
    button.after(input);
  }
  const finish = (save, restoreFocus = false) => {
    if (renameEditor?.input !== input) return;
    renameEditor = null;
    if (location === "title") {
      input.remove();
      button.hidden = false;
    }
    const name = input.value.trim() || record.name;
    if (save && name !== record.name && current?.id === id) {
      current = { ...current, name };
      persist({ metadataOnly: true });
    } else {
      if (save && name !== record.name) {
        const modified = { ...records.get(id), name, updated: revision() };
        records.set(id, modified);
        void store.write(modified).then(saved => { if (!saved) notify("The name could not be saved."); });
      }
      renderLibrary();
    }
    if (restoreFocus) {
      if (location === "title") button.focus({ preventScroll: true });
      else [...$("#drawing-list").querySelectorAll("[data-drawing-menu]")].find(button => button.dataset.drawingMenu === id)?.focus({ preventScroll: true });
    }
  };
  renameEditor = { id, location, input, finish };
  input.addEventListener("blur", () => finish(true));
  input.addEventListener("keydown", event => {
    if (event.isComposing || !["Enter", "Escape"].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    finish(event.key === "Enter", true);
  });
  input.focus({ preventScroll: true });
  input.select();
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
  pauseFrames(false);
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
  pauseFrames(false);
  commitTransient();
  const animation = current.frames.length > 1;
  const type = animation ? "GIF" : "JPG";
  showModal("Export " + type, '<div class="field"><label for="export-name">File name</label><input id="export-name" name="name" maxlength="120" required></div>', {
    label: "Export " + type, onSubmit: async values => {
      const name = drawingName(values.get("name")).replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_").replace(/\.(jpe?g|gif)$/i, "") + "." + (animation ? "gif" : "jpg");
      if (animation) {
        notify("Encoding GIF…");
        try { await exportGIF(current, name); }
        catch { notify("The GIF could not be exported."); }
      } else {
        art.toBlob(blob => void saveDownload(blob, name), "image/jpeg", .94);
      }
    },
  });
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
  "Night Garden": { header:"#211d21","header-text":"#f7e9ee",accent:"#dfa8b9","accent-soft":"#523a48","accent-ink":"#ffdeea",panel:"#292429",surface:"#322b31",workspace:"#252525",grid:"#64535d",text:"#f4e9ee",muted:"#cbbac3",border:"#60525b",paper:"#ffffff" },
};
const themeBackgrounds = {
  "night-garden": { label: "Night Garden", file: "night-garden.webp" },
};
const presetBackgrounds = { "Night Garden": "night-garden" };

async function readThemeBackground(source) {
  const image = typeof source === "string" ? iconDataBlob(source) : source;
  if (!(image instanceof Blob) || !Object.hasOwn(iconImageExtensions, image.type)) throw new Error("Unsupported background image");
  const decoded = await loadIconImage(image);
  if (!decoded.naturalWidth || !decoded.naturalHeight) throw new Error("Empty background image");
  return image;
}

function normalizeTheme(value) {
  const input = value && typeof value === "object" ? value : {};
  const clean = { ...baseTheme, colors: {} };
  if (Object.hasOwn(presets, input.preset)) clean.preset = input.preset;
  for (const key of ["font", "mono", "css"]) {
    if (typeof input[key] === "string") clean[key] = input[key].slice(0, key === "css" ? 100000 : 300);
  }
  for (const [key, value] of Object.entries(input.colors || {})) {
    if (Object.hasOwn(colorFields, key) && /^#[0-9a-f]{6}$/i.test(value)) clean.colors[key] = value;
  }
  if (input.spriteSheet?.blob instanceof Blob) clean.spriteSheet = input.spriteSheet;
  const image = input.backgroundImage;
  if (image === "none" || (typeof image === "string" && Object.hasOwn(themeBackgrounds, image)) || image instanceof Blob) clean.backgroundImage = image;
  return clean;
}
async function readTheme(value) {
  const clean = normalizeTheme(value);
  if (typeof value?.spriteSheet === "string") clean.spriteSheet = await readIconSheet(value.spriteSheet);
  else if (!clean.spriteSheet && value?.icons && typeof value.icons === "object") {
    clean.spriteSheet = await migrateIconSheet(value.icons, clean.colors.text || presets[clean.preset].text);
  }
  if (typeof value?.backgroundImage === "string" && value.backgroundImage.startsWith("data:")) {
    clean.backgroundImage = await readThemeBackground(value.backgroundImage);
  }
  return clean;
}
async function themeJSON(value) {
  const [spriteSheet, backgroundImage] = await Promise.all([
    value.spriteSheet ? iconDataURL(value.spriteSheet.blob) : null,
    value.backgroundImage instanceof Blob ? iconDataURL(value.backgroundImage) : value.backgroundImage,
  ]);
  return { ...value, spriteSheet, backgroundImage };
}
async function saveTheme(value) {
  applyTheme(value);
  const applied = theme;
  if (await store.writeTheme(applied)) return;
  try {
    const json = await themeJSON(applied);
    if (theme !== applied || store.set("pixel-desk:theme", json)) return;
  } catch {}
  if (theme === applied) notify("The theme could not be saved. Export the JSON to keep a copy.");
}
function applyTheme(value) {
  const previousSheet = theme.spriteSheet;
  theme = normalizeTheme(value);
  const root = document.documentElement;
  const colors = { ...presets[theme.preset], ...theme.colors };
  for (const [key, value] of Object.entries(colors)) {
    root.style.setProperty("--" + key, value);
  }
  if (theme.font) root.style.setProperty("--ui-font", theme.font);
  else root.style.removeProperty("--ui-font");
  if (theme.mono) root.style.setProperty("--mono-font", theme.mono);
  else root.style.removeProperty("--mono-font");
  const image = theme.backgroundImage ?? presetBackgrounds[theme.preset];
  if (themeBackgroundURL) URL.revokeObjectURL(themeBackgroundURL);
  themeBackgroundURL = image instanceof Blob ? URL.createObjectURL(image) : null;
  const imageSource = themeBackgroundURL || themeBackgrounds[image]?.file;
  root.toggleAttribute("data-theme-image", Boolean(imageSource));
  if (imageSource) {
    root.style.setProperty("--theme-image", `url("${imageSource}")`);
    root.style.setProperty("--theme-panel-rgb", rgba(colors.panel).slice(0, 3).join(" "));
    root.style.setProperty("--theme-surface-rgb", rgba(colors.surface).slice(0, 3).join(" "));
  } else {
    for (const name of ["--theme-image", "--theme-panel-rgb", "--theme-surface-rgb"]) root.style.removeProperty(name);
  }
  $("#custom-style").textContent = theme.css;
  if (previousSheet !== theme.spriteSheet) {
    if (themeIconURL) URL.revokeObjectURL(themeIconURL);
    themeIconURL = theme.spriteSheet && URL.createObjectURL(theme.spriteSheet.blob);
    root.toggleAttribute("data-custom-icons", Boolean(themeIconURL));
    if (themeIconURL) root.style.setProperty("--icon-sheet", `url("${themeIconURL}")`);
    else root.style.removeProperty("--icon-sheet");
  }
  renderIcons();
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
      <div class="field"><label for="theme-background">Background image</label><select id="theme-background">
        <option value="">Preset default</option>
        <option value="none">No image</option>
        ${Object.entries(themeBackgrounds).map(([id, { label }]) => `<option value="${id}">${label}</option>`).join("")}
        <option id="theme-background-custom" value="custom" hidden>Uploaded image</option>
      </select></div>
      <button type="button" class="button" id="background-upload">Upload image</button>
      <input id="background-file" type="file" accept="${Object.keys(iconImageExtensions).join(",")}" hidden>
    </div>
    <p class="note" id="background-error" role="status" hidden></p>
    <fieldset class="sprite-settings">
      <legend>Icon sprite sheet</legend>
      <div class="theme-row">
        <button type="button" class="button" id="icon-download">Download sheet</button>
        <button type="button" class="button" id="icon-upload">Upload sheet</button>
        <button type="button" class="button" id="icon-reset">Use default sheet</button>
        <input id="icon-file" type="file" accept="${Object.keys(iconImageExtensions).join(",")}" hidden>
      </div>
      <p id="sprite-status" class="note" role="status"></p>
      <details>
        <summary>Icon layout</summary>
        <p class="note">Use ${iconColumns} columns and ${iconRows} rows of equal cells at any resolution. Keep each icon in its slot.</p>
        <div id="sprite-layout" style="grid-template-columns: repeat(${iconColumns}, minmax(0, 1fr))">
          ${Array.from({ length: iconColumns * iconRows }, (_, index) => {
            const name = iconNames[index];
            return name ? `<div class="sprite-cell"><span data-icon="${name}"></span><small>${name}</small></div>` : '<div class="sprite-cell" aria-hidden="true"></div>';
          }).join("")}
        </div>
      </details>
    </fieldset>
    <div class="field"><label for="theme-css">Custom CSS</label><textarea id="theme-css" name="css" maxlength="100000" placeholder=".desk { background-size: 320px; }"></textarea></div>
    <div class="theme-row">
      <button type="button" class="button" id="theme-import">Import JSON</button><button type="button" class="button" id="theme-export">Export JSON</button><button type="button" class="button" id="theme-reset">Restore defaults</button>
      <input id="theme-file" type="file" accept=".json,application/json" hidden>
    </div>`,
  { label: "Save theme", onSubmit: values => void saveTheme(collect(values)) });
  const iconInput = $("#icon-file");
  const iconLayout = $("#sprite-layout");
  const iconStatus = $("#sprite-status");
  const themeSubmit = $("#modal-actions button[type=submit]");
  const backgroundSelect = $("#theme-background");
  const backgroundInput = $("#background-file");
  const backgroundError = $("#background-error");
  let uploadedBackground;
  let previewURL;
  let revision = 0;
  modal.addEventListener("close", () => {
    revision++;
    if (previewURL) URL.revokeObjectURL(previewURL);
  }, { once: true });
  function updateSheetPreview() {
    if (previewURL) URL.revokeObjectURL(previewURL);
    const sheet = working.spriteSheet;
    previewURL = sheet && URL.createObjectURL(sheet.blob);
    iconLayout.style.setProperty("--icon-sheet", `url("${previewURL || defaultIconSheet}")`);
    iconStatus.textContent = sheet ? `Custom sheet · ${sheet.width} × ${sheet.height} px` : "Default sheet · 192 × 144 px";
    $("#icon-reset").disabled = !sheet;
  }
  function fillTheme() {
    $("#theme-preset").value = working.preset;
    $("#theme-font").value = working.font;
    $("#theme-mono").value = working.mono;
    $("#theme-css").value = working.css;
    updateBackgroundField();
    for (const [key, value] of Object.entries({ ...presets[working.preset], ...working.colors })) {
      modal.querySelector('[name="color-' + key + '"]').value = value;
    }
    updateSheetPreview();
  }
  function updateBackgroundField() {
    backgroundError.hidden = true;
    if (working.backgroundImage instanceof Blob) uploadedBackground = working.backgroundImage;
    $("#theme-background-custom").hidden = !uploadedBackground;
    backgroundSelect.value = working.backgroundImage instanceof Blob ? "custom" : working.backgroundImage || "";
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
  backgroundSelect.onchange = () => {
    working.backgroundImage = backgroundSelect.value === "custom" ? uploadedBackground : backgroundSelect.value || null;
    backgroundError.hidden = true;
  };
  $("#background-upload").onclick = () => backgroundInput.click();
  backgroundInput.onchange = async () => {
    const file = backgroundInput.files[0];
    if (!file) return;
    backgroundInput.value = "";
    const request = ++revision;
    themeSubmit.disabled = true;
    try {
      const image = await readThemeBackground(file);
      if (request !== revision || !modal.open || !backgroundInput.isConnected) return;
      working.backgroundImage = image;
      updateBackgroundField();
    } catch {
      if (request === revision && modal.open) {
        backgroundError.textContent = "Choose a readable PNG, SVG, GIF, WebP, or JPEG image.";
        backgroundError.hidden = false;
      }
    } finally {
      if (request === revision) themeSubmit.disabled = false;
    }
  };
  $("#icon-download").onclick = async () => {
    try {
      const sheet = working.spriteSheet;
      const response = sheet ? null : await fetch(defaultIconSheet);
      if (response && !response.ok) throw new Error();
      const blob = sheet ? sheet.blob : await response.blob();
      await saveDownload(blob, "dp-wow-icons." + (sheet ? iconImageExtensions[blob.type] : "png"));
    } catch { notify("The icon sheet could not be downloaded."); }
  };
  $("#icon-upload").onclick = () => iconInput.click();
  $("#icon-reset").onclick = () => {
    revision++;
    themeSubmit.disabled = false;
    working.spriteSheet = null;
    updateSheetPreview();
  };
  iconInput.onchange = async () => {
    const file = iconInput.files[0];
    if (!file) return;
    iconInput.value = "";
    const request = ++revision;
    themeSubmit.disabled = true;
    try {
      const sheet = await readIconSheet(file);
      if (request !== revision || !modal.open || !iconInput.isConnected) return;
      working.spriteSheet = sheet;
      updateSheetPreview();
    } catch {
      if (request === revision) iconStatus.textContent = "Choose a readable PNG, SVG, GIF, WebP, or JPEG sheet.";
    } finally {
      if (request === revision) themeSubmit.disabled = false;
    }
  };
  $("#theme-reset").onclick = () => {
    revision++;
    themeSubmit.disabled = false;
    working = normalizeTheme(baseTheme);
    uploadedBackground = null;
    fillTheme();
  };
  $("#theme-export").onclick = async () => {
    try {
      const json = await themeJSON(collect());
      await saveDownload(new Blob([JSON.stringify(json, null, 2)], { type: "application/json" }), "dp-wow-theme.json");
    } catch { notify("The theme could not be exported."); }
  };
  $("#theme-import").onclick = () => $("#theme-file").click();
  $("#theme-file").onchange = async event => {
    const file = event.target.files[0];
    if (!file) return;
    event.target.value = "";
    const request = ++revision;
    themeSubmit.disabled = true;
    try {
      const imported = JSON.parse(await file.text());
      if (!imported || typeof imported !== "object" || Array.isArray(imported)) throw new Error();
      const value = await readTheme(imported);
      if (request !== revision || !modal.open || !iconInput.isConnected) return;
      working = value;
      uploadedBackground = null;
      fillTheme();
    } catch {
      if (request === revision) iconStatus.textContent = "That theme file could not be read.";
    } finally {
      if (request === revision) themeSubmit.disabled = false;
    }
  };
}
function showDownloads() {
  showModal("Download drawing program wow", `
    <p>Use dp-wow offline in a native desktop window. Drawings stay in the app on that device.</p>
    <div class="download-list">
      <a class="download-link" href="downloads/dp-wow-macos.zip" download><span data-icon="download"></span><strong>macOS</strong><small>Apple silicon &amp; Intel · ZIP</small></a>
      <a class="download-link" href="downloads/dp-wow-windows-x64.zip" download><span data-icon="download"></span><strong>Windows</strong><small>x64 · ZIP</small></a>
      <a class="download-link" href="downloads/dp-wow-linux-amd64.deb" download><span data-icon="download"></span><strong>Linux</strong><small>Debian / Ubuntu x64 · DEB</small></a>
      <a class="download-link" href="https://github.com/blueforesticarus/drawing_program_wow" target="_blank" rel="noopener noreferrer" data-desktop-target="source"><span data-icon="file"></span><strong>Source code</strong><small>GitHub · Nix flake</small></a>
    </div>
    <p class="note">Desktop builds are unsigned. Windows uses Microsoft Edge WebView2. Linux uses WebKitGTK 4.1.</p>
    <p id="download-status" class="note" role="status" hidden></p>`);
  if (window.pixelDeskDesktop) {
    for (const link of $("#modal-body").querySelectorAll(".download-link")) {
      link.addEventListener("click", async event => {
        event.preventDefault();
        const status = $("#download-status");
        const target = link.dataset.desktopTarget || link.getAttribute("href").split("/").pop();
        const destination = target === "source" ? "GitHub" : "the download";
        try {
          const response = await fetch("/__desktop/download/" + target, {
            method: "POST", headers: { "X-Pixel-Desk": window.pixelDeskDesktop },
          });
          if (!response.ok) throw new Error();
          status.textContent = `Opened ${destination} in your browser.`;
        } catch {
          status.textContent = `Could not open ${destination} in your browser.`;
        }
        status.hidden = false;
      });
    }
  }
}
function showHelp() {
  showModal("Keyboard shortcuts", '<dl class="shortcuts">' + [
    ["New drawing","Ctrl / ⌘ + N"],["Open image","Ctrl / ⌘ + O"],["Export image","Ctrl / ⌘ + S"],
    ["Undo / Redo","Ctrl / ⌘ + Z / Shift + Z"],["Cut / Copy / Paste","Ctrl / ⌘ + X / C / V"],
    ["Select all","Ctrl / ⌘ + A"],["Clear pixels inside selection","Delete"],["Apply paste or shape","Enter"],
    ["Apply text","Ctrl / ⌘ + Enter"],["Clear the mask or cancel","Esc"],["Constrain a line or shape","Shift + drag"],
    ["Play / pause animation","Space"],["Previous / next frame",", / ."],["Playback speed while playing","+/−"],["Jump to a keyframe","Shift + click seek"],
    ["Swap colors","X"],["Zoom","+/−"],["Pick a screen color for Color 2","Shift + I"], ...tools.map(([, label, key]) => [label, key]),
  ].map(([label, key]) => "<dt>" + label + "</dt><dd>" + key + "</dd>").join("") + "</dl>");
}
function toggleLibrary(show = $("#library").hidden) {
  $("#library").hidden = !show;
  $(".workbench").classList.toggle("library-closed", !show);
  $("#library-toggle").setAttribute("aria-expanded", String(show));
  if (autoFit) fitCanvas();
}
async function openImage(file) {
  const signature = new Uint8Array(await file.slice(0, 6).arrayBuffer());
  const magic = String.fromCharCode(...signature);
  if (magic === "GIF87a" || magic === "GIF89a") {
    pauseFrames(false);
    busy = true;
    try { await importGIF(file); }
    catch { notify("This GIF could not be opened. The maximum side is " + maxSide + " px."); }
    finally { busy = false; }
    return;
  }
  if (!(signature[0] === 0xff && signature[1] === 0xd8 && signature[2] === 0xff)) {
    notify("Choose a JPG or GIF file.");
    return;
  }
  await readImage(file, image => {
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
  all: () => { setTool("select"); commitFloating(); makeSelection({ x: 0, y: 0, w: art.width, h: art.height }); },
  clear: clearFrame,
  "clear-selection": clearSelection,
  "choose-font": showFontPicker,
  "apply-text": () => { commitText(); art.focus({ preventScroll: true }); },
  "cancel-text": cancelText,
  "play-frames": playFrames,
  "frame-grid": toggleFrameGrid,
  "insert-frame": () => void editFrames("insert", current.activeFrame),
  "delete-frame": () => void editFrames("delete", current.activeFrame),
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
  palettes: showPalettes,
  "add-palette-color": () => openColorPicker($(".custom-color"), { add: true }),
  downloads: showDownloads,
  help: showHelp,
  foreground: () => openColorPicker($("#foreground")),
  background: () => openColorPicker($("#background"), { secondary: true }),
  swap: () => { [foreground, background] = [background, foreground]; updateColors(); },
  "close-modal": () => modal.close(),
};
function item(label, key, shortcut, disabled) { return [label, actions[key], shortcut, disabled]; }
menus = {
  file: () => [item("New drawing", "new", "Ctrl+N"), item("Open JPG or GIF…", "open", "Ctrl+O"), item("Duplicate drawing", "duplicate"), item("Rename drawing…", "rename"), [], item("Export image…", "export", "Ctrl+S")],
  edit: () => [item("Undo", "undo", "Ctrl+Z", !history.length && !floating && !curve && !polygon && !textEdit), item("Redo", "redo", "Ctrl+Shift+Z", !future.length), [], item("Cut", "cut", "Ctrl+X"), item("Copy", "copy", "Ctrl+C"), item("Paste", "paste", "Ctrl+V"), item("Select all", "all", "Ctrl+A"), item("Delete selection", "delete", "Delete", !selection), item("Clear frame", "clear")],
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
$("#tools").insertAdjacentHTML("beforeend", '<button type="button" data-action="clear" aria-label="Clear frame" title="Clear frame · Undo with Ctrl / ⌘ + Z"><span data-icon="clear"></span></button>');
initPalettes();
initColorPicker();
document.addEventListener("click", event => {
  const button = event.target.closest("button");
  if (!button) { if (!event.target.closest("#menu-popup")) dismissMenu(); return; }
  if (button.dataset.menu && ready) { showMenu(button, menus[button.dataset.menu]()); return; }
  if (button.dataset.drawingMenu) {
    const id = button.dataset.drawingMenu;
    showMenu(button, [
      ["Rename…", () => renameDrawing(id, "card")],
      ["Duplicate", () => duplicateDrawing(id)],
      ["Delete…", () => removeDrawing(id)],
    ]);
    return;
  }
  if (button.closest("#menu-popup")) return;
  dismissMenu();
  if (button.dataset.tool && ready && !busy) activateTool(button.dataset.tool, event.shiftKey);
  if (button.dataset.color) setColor(button.dataset.color);
  if (button.dataset.drawing) void switchDrawing(button.dataset.drawing);
  if (button.dataset.action) run(button.dataset.action);
});
$("#palette").addEventListener("contextmenu", event => {
  const color = event.target.closest("[data-color]")?.dataset.color;
  if (color) { event.preventDefault(); setColor(color, true); }
});
$("#size").addEventListener("change", event => { sizes[tool] = Number(event.target.value); });
$("#file-input").addEventListener("change", event => {
  const file = event.target.files[0];
  if (file && ready && !busy) void openImage(file).catch(() => notify("This file could not be opened."));
  event.target.value = "";
});
art.addEventListener("pointerdown", beginGesture);
art.addEventListener("pointermove", moveGesture);
art.addEventListener("pointerup", endGesture);
art.addEventListener("pointercancel", () => { if (gesture) cancelTransient(false); });
art.addEventListener("contextmenu", event => event.preventDefault());
art.addEventListener("pointerleave", () => { $("#coordinates").textContent = "—"; });
viewport.addEventListener("scroll", () => { renderRulers(); placeSelectionClose(); }, { passive: true });
viewport.addEventListener("wheel", event => {
  if (event.ctrlKey || event.metaKey) { event.preventDefault(); changeZoom(event.deltaY < 0 ? 1 : -1, pointFor(event)); }
}, { passive: false });
viewport.addEventListener("dragover", event => { if (event.dataTransfer.types.includes("Files")) event.preventDefault(); });
viewport.addEventListener("drop", event => {
  event.preventDefault();
  const file = event.dataTransfer.files[0];
  if (ready && !busy && file) void openImage(file).catch(() => notify("This file could not be opened."));
});

document.addEventListener("paste", event => {
  if (!ready || busy || modal.open || event.target.matches("input,textarea,[contenteditable=true]")) return;
  const file = [...(event.clipboardData?.files || [])].find(file => file.type.startsWith("image/"));
  if (file) { event.preventDefault(); void readImage(file, pasteImage); }
  else if (copied) { event.preventDefault(); void pasteImage(copied); }
});
document.addEventListener("keydown", event => {
  if (modal.open || event.target.matches("input,textarea,select,[contenteditable=true]")) return;
  if (!ready) return;
  const key = event.key.toLowerCase();
  const command = event.ctrlKey || event.metaKey;
  if (key === " " && !command && !event.altKey) {
    event.preventDefault();
    if (!event.repeat) playFrames();
    return;
  }
  const fpsStep = playbackSpeedStep(key);
  if (!command && !event.altKey && fpsStep && (playing || $(".play-group").matches(":hover, :focus-within"))) {
    event.preventDefault();
    stepPlaybackSpeed(fpsStep);
    return;
  }
  if (busy) return;
  const shortcuts = { n:"new",o:"open",s:"export",z:event.shiftKey ? "redo" : "undo",y:"redo",x:"cut",c:"copy",a:"all" };
  if (command && shortcuts[key]) {
    event.preventDefault();
    run(shortcuts[key]);
    return;
  }
  if (command || event.altKey) return;
  if (key === "escape") {
    if (screenPick) { screenPick.abort(); return; }
    dismissMenu();
    if (textEdit) cancelText();
    else if (frameGridOpen) toggleFrameGrid(false);
    else if (playing) pauseFrames();
    else if (sizeDrag) endResizeGuide();
    else cancelTransient();
    return;
  }
  if (key === "," || key === ".") {
    event.preventDefault();
    seekFrame(key === "," ? -1 : 1);
    return;
  }
  if (key === "enter" && (floating || curve || polygon || textEdit) && (event.target === art || event.target === document.body)) {
    event.preventDefault();
    commitTransient();
    return;
  }
  if (floating && key.startsWith("arrow")) {
    event.preventDefault();
    const distance = event.shiftKey ? 10 : 1;
    if (key === "arrowleft") floating.x -= distance;
    if (key === "arrowright") floating.x += distance;
    if (key === "arrowup") floating.y -= distance;
    if (key === "arrowdown") floating.y += distance;
    redrawPreview();
    return;
  }
  const plain = { x:"swap", "+":"zoom-in", "=":"zoom-in", "-":"zoom-out", delete:"delete", backspace:"delete", "?":"help" };
  if (plain[key]) { event.preventDefault(); run(plain[key]); return; }
  const matched = tools.find(([, , shortcut]) => shortcut.toLowerCase() === key);
  if (matched && !event.repeat) activateTool(matched[0], event.shiftKey);
});
if (window.ResizeObserver) {
  const observer = new ResizeObserver(() => { updateToolbarLayout(); if (autoFit) fitCanvas(); else { renderRulers(); placeSelectionClose(); } });
  observer.observe(viewport);
  observer.observe($(".workbench"));
} else {
  window.addEventListener("resize", () => { updateToolbarLayout(); if (autoFit) fitCanvas(); else renderRulers(); });
}
window.addEventListener("pagehide", () => { renameEditor?.finish(true); pauseFrames(); commitTransient(); });
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") { pauseFrames(); commitTransient(); }
});
async function initialize() {
  const initialTheme = theme;
  const storedTheme = await store.readTheme();
  const loadedTheme = await readTheme(storedTheme).catch(() => normalizeTheme(storedTheme));
  if (theme === initialTheme) {
    applyTheme(loadedTheme);
    if (storedTheme?.icons && loadedTheme.spriteSheet) void store.writeTheme(loadedTheme);
  }
  updateColors();
  setTool(tool);
  initTimeline();
  initResizeHandles();
  initTextControls();
  initFontLibrary();
  toggleLibrary(window.innerWidth > 590);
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
