"use strict";

let sizeDrag;
let floating;
const textStyle = { size: 24, color: null, font: "sans-serif", bold: false, italic: false, opaque: false };
let textHandleDrag;

function pathPolygon(context, points, x = 0, y = 0) {
  context.moveTo(points[0].x - x, points[0].y - y);
  for (const point of points.slice(1)) context.lineTo(point.x - x, point.y - y);
  context.closePath();
}
function selectionPath(path, item = selection, x = 0, y = 0) {
  if (item.points) pathPolygon(path, item.points, x, y);
  else path.rect(item.x - x, item.y - y, item.w, item.h);
}
function makeSelection(rect, points) {
  selection = { ...rect, points };
  if (points) {
    const mask = makeCanvas(rect.w, rect.h).getContext("2d", { willReadFrequently: true });
    mask.beginPath();
    selectionPath(mask, selection, rect.x, rect.y);
    mask.fill("evenodd");
    selection.mask = mask.getImageData(0, 0, rect.w, rect.h).data;
  }
  redrawPreview();
}
function selectionContains(x, y) {
  if (!selection) return true;
  const dx = x - selection.x;
  const dy = y - selection.y;
  if (dx < 0 || dx >= selection.w || dy < 0 || dy >= selection.h) return false;
  return !selection.mask || selection.mask[(dy * selection.w + dx) * 4 + 3] >= 128;
}
function masked(context, operation) {
  if (!selection) return operation();
  context.save();
  try {
    const path = new Path2D();
    selectionPath(path);
    context.clip(path, "evenodd");
    return operation();
  } finally { context.restore(); }
}
function clearSelection() {
  selection = null;
  redrawPreview();
}
function selectionPixels(source = art, transparent = $("#selection-mode").value === "transparent") {
  const item = selection || { x: 0, y: 0, w: source.width, h: source.height };
  const image = makeCanvas(item.w, item.h);
  const dest = image.getContext("2d", { willReadFrequently: transparent });
  if (selection) {
    const path = new Path2D();
    selectionPath(path, item, item.x, item.y);
    dest.clip(path, "evenodd");
  }
  dest.drawImage(source, -item.x, -item.y);
  if (transparent) {
    const pixels = dest.getImageData(0, 0, item.w, item.h);
    const [r, g, b] = rgba(background);
    for (let i = 0; i < pixels.data.length; i += 4) {
      if (pixels.data[i] === r && pixels.data[i + 1] === g && pixels.data[i + 2] === b) pixels.data[i + 3] = 0;
    }
    dest.putImageData(pixels, 0, 0);
  }
  return image;
}
function deleteSelection() {
  if (floating) {
    floating = null;
    redrawPreview();
    updateHistoryButtons();
    return;
  }
  if (!selection) return;
  checkpoint();
  masked(ctx, () => paintBackground());
  persist();
}
function commitFloating() {
  if (!floating) return;
  const item = floating;
  floating = null;
  checkpoint();
  masked(ctx, () => ctx.drawImage(item.image, item.x, item.y));
  persist();
}
function drawSelectionPreview() {
  if (floating) masked(preview, () => preview.drawImage(floating.image, floating.x, floating.y));
  if (selection && !playing) {
    if (!["select", "lasso"].includes(tool)) {
      const shade = new Path2D();
      shade.rect(0, 0, art.width, art.height);
      selectionPath(shade);
      preview.fillStyle = "#28233a29";
      preview.fill(shade, "evenodd");
    }
    const outline = new Path2D();
    selectionPath(outline);
    drawDashed(outline);
  }
  if (floating) dashRect({ x: floating.x, y: floating.y, w: floating.image.width, h: floating.image.height });
  placeSelectionClose();
}
function drawDashed(path) {
  preview.save();
  preview.lineWidth = 1;
  preview.strokeStyle = "#fff";
  preview.stroke(path);
  preview.strokeStyle = "#211834";
  preview.setLineDash([3, 3]);
  preview.stroke(path);
  preview.restore();
}
function dashRect({ x, y, w, h }) {
  const path = new Path2D();
  path.rect(x + .5, y + .5, w - 1, h - 1);
  drawDashed(path);
}
function placeSelectionClose() {
  const close = $("#selection-close");
  if (!selection || playing || frameGridOpen) { close.hidden = true; return; }
  const canvas = art.getBoundingClientRect();
  const view = viewport.getBoundingClientRect();
  const sx = canvas.width / art.width;
  const sy = canvas.height / art.height;
  const left = canvas.left + selection.x * sx;
  const top = canvas.top + selection.y * sy;
  const right = left + selection.w * sx;
  const bottom = top + selection.h * sy;
  if (left > view.right || right < view.left || top > view.bottom || bottom < view.top) { close.hidden = true; return; }
  const clamp = (n, from, to) => Math.min(Math.max(n, from), Math.max(from, to));
  let x = clamp(right - 16, view.left, view.right - 17);
  let y = clamp(top, view.top, view.bottom - 17);
  if (right + 19 <= view.right && right >= view.left) x = right + 2;
  else if (top - 19 >= view.top) y = top - 19;
  else if (left - 19 >= view.left) x = left - 19;
  else if (bottom + 19 <= view.bottom) y = bottom + 2;
  else y = view.top - 19;
  close.style.left = x + "px";
  close.style.top = y + "px";
  close.hidden = false;
}

function showDimensions(width = art.width, height = art.height) {
  $("#width-value").value = width;
  $("#height-value").value = height;
}
function dragDimensions(event) {
  const data = sizeDrag;
  const dx = Math.round((event.clientX - data.x) / data.sx);
  const dy = Math.round((event.clientY - data.y) / data.sy);
  const clamp = value => Math.min(maxSide, Math.max(1, value));
  const width = clamp(data.w + (data.edge.includes("e") ? dx : data.edge.includes("w") ? -dx : 0));
  const height = clamp(data.h + (data.edge.includes("s") ? dy : data.edge.includes("n") ? -dy : 0));
  const offsetX = data.edge.includes("w") ? width - data.w : 0;
  const offsetY = data.edge.includes("n") ? height - data.h : 0;
  return { width, height, offsetX, offsetY };
}
function resizeTooltip(edge, width, height, image, guide = image) {
  const tip = $("#resize-tooltip");
  tip.textContent = width + " × " + height + " px";
  tip.hidden = false;
  const w = tip.offsetWidth;
  const h = tip.offsetHeight;
  const bounds = viewport.getBoundingClientRect();
  const x = edge.includes("w") ? guide.left : edge.includes("e") ? guide.right : (guide.left + guide.right) / 2;
  const y = edge.includes("n") ? guide.top : edge.includes("s") ? guide.bottom : (guide.top + guide.bottom) / 2;
  const clamp = (n, min, max) => Math.min(Math.max(n, min), Math.max(min, max));
  const left = Math.min(image.left, guide.left);
  const right = Math.max(image.right, guide.right);
  const top = Math.min(image.top, guide.top);
  const bottom = Math.max(image.bottom, guide.bottom);
  const coords = {
    n: [clamp(x - w / 2, bounds.left, bounds.right - w), top - h - 2],
    s: [clamp(x - w / 2, bounds.left, bounds.right - w), bottom + 2],
    w: [left - w - 2, clamp(y - h / 2, bounds.top, bounds.bottom - h)],
    e: [right + 2, clamp(y - h / 2, bounds.top, bounds.bottom - h)],
  };
  const order = [...new Set([...edge, "n", "s", "e", "w"])];
  const place = order.map(side => coords[side]).find(([x, y]) => x >= bounds.left && x + w <= bounds.right && y >= bounds.top && y + h <= bounds.bottom)
    || [clamp(x - w / 2, bounds.left, bounds.right - w), bounds.bottom + 2];
  tip.style.left = place[0] + "px";
  tip.style.top = place[1] + "px";
}
function updateResizeGuide(event) {
  const size = dragDimensions(event);
  const { sx, sy, image, edge } = sizeDrag;
  const bounds = viewport.getBoundingClientRect();
  const left = image.left - size.offsetX * sx;
  const top = image.top - size.offsetY * sy;
  const right = left + size.width * sx;
  const bottom = top + size.height * sy;
  const clipping = $("#resize-overlay");
  clipping.hidden = false;
  Object.assign(clipping.style, { left: bounds.left + "px", top: bounds.top + "px", width: bounds.width + "px", height: bounds.height + "px" });
  Object.assign($("#resize-guide").style, { left: left - bounds.left + "px", top: top - bounds.top + "px", width: right - left + "px", height: bottom - top + "px" });
  resizeTooltip(edge, size.width, size.height, image, { left, top, right, bottom });
  showDimensions(size.width, size.height);
}
function endResizeGuide() {
  $("#resize-overlay").hidden = $("#resize-tooltip").hidden = true;
  sizeDrag = null;
  showDimensions();
}
function initResizeHandles() {
  for (const handle of document.querySelectorAll(".resize-handle")) {
    const edge = handle.dataset.edge;
    handle.addEventListener("pointerenter", event => {
      if (!sizeDrag && event.pointerType !== "touch") resizeTooltip(edge, art.width, art.height, art.getBoundingClientRect());
    });
    handle.addEventListener("pointerleave", () => { if (!sizeDrag) $("#resize-tooltip").hidden = true; });
    handle.addEventListener("pointerdown", event => {
      if (!ready || busy || playing || sizeDrag || event.button !== 0) return;
      event.preventDefault();
      const image = art.getBoundingClientRect();
      sizeDrag = { edge, image, pointer: event.pointerId, x: event.clientX, y: event.clientY, w: art.width, h: art.height, sx: image.width / art.width, sy: image.height / art.height };
      handle.setPointerCapture(event.pointerId);
      updateResizeGuide(event);
    });
    handle.addEventListener("pointermove", event => { if (sizeDrag?.pointer === event.pointerId) updateResizeGuide(event); });
    handle.addEventListener("pointerup", event => {
      if (sizeDrag?.pointer !== event.pointerId) return;
      const { width, height, offsetX, offsetY } = dragDimensions(event);
      endResizeGuide();
      void resizeCanvas(width, height, false, offsetX, offsetY);
    });
    handle.addEventListener("lostpointercapture", () => { if (sizeDrag) endResizeGuide(); });
    handle.addEventListener("click", event => { if (event.detail === 0) run("resize"); });
  }
  for (const id of ["width-value", "height-value"]) {
    const input = $("#" + id);
    input.addEventListener("change", () => {
      if (!ready || busy || !input.checkValidity() || !input.value) { showDimensions(); return; }
      const width = id === "width-value" ? input.valueAsNumber : art.width;
      const height = id === "height-value" ? input.valueAsNumber : art.height;
      void resizeCanvas(width, height);
    });
    input.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === "Escape") {
        event.preventDefault();
        if (event.key === "Escape") showDimensions();
        input.blur();
      }
    });
  }
}
function updateToolbarLayout() {
  const workbench = $(".workbench");
  const needed = tool === "text" ? 324 : tool === "brush" || ["rectangle", "rounded", "ellipse", "polygon"].includes(tool) ? 277 : 250;
  workbench.classList.toggle("compact-tools", workbench.clientHeight < needed);
}
function textFont(item, scale = 1) {
  const family = item.font === "Pixelify Sans" ? '"Pixelify Sans"' : item.font;
  return (item.italic ? "italic " : "") + (item.bold ? "bold " : "") + item.size * scale + "px " + family;
}
function textLines(context, value, width) {
  const result = [];
  for (const paragraph of value.split("\n")) {
    let line = "";
    for (const word of paragraph.match(/\S+\s*|\s+/g) || []) {
      if (line && context.measureText(line + word.trimEnd()).width > width) {
        result.push(line.trimEnd());
        line = "";
      }
      if (context.measureText(word.trimEnd()).width <= width) { line += word; continue; }
      for (const char of Array.from(word)) {
        if (line && context.measureText(line + char).width > width) { result.push(line); line = ""; }
        line += char;
      }
    }
    result.push(line);
  }
  return result;
}
function drawText(context, item) {
  if (!item?.value) return;
  masked(context, () => {
    context.save();
    context.translate(item.x + item.w / 2, item.y + item.h / 2);
    context.rotate(item.angle);
    context.translate(-item.w / 2, -item.h / 2);
    context.beginPath();
    context.rect(0, 0, item.w, item.h);
    context.clip();
    if (item.opaque) {
      context.fillStyle = background;
      context.fillRect(0, 0, item.w, item.h);
    }
    context.textBaseline = "top";
    context.font = textFont(item);
    context.fillStyle = item.color;
    const lineHeight = Math.ceil(item.size * 1.2);
    textLines(context, item.value, item.w).forEach((line, index) => context.fillText(line, 0, index * lineHeight));
    context.restore();
  });
}
function layoutText() {
  const box = $("#text-box");
  box.hidden = !textEdit;
  if (!textEdit) return;
  const { x, y, angle, w, h, size, color } = textEdit;
  Object.assign(box.style, { left: x * zoom + "px", top: y * zoom + "px", width: w * zoom + "px", height: h * zoom + "px", transform: "rotate(" + angle + "rad)" });
  const input = $("#canvas-text");
  input.style.font = textFont(textEdit, zoom);
  input.style.lineHeight = Math.ceil(size * 1.2) * zoom + "px";
  input.style.caretColor = color;
}
function updateTextStyle(key, value) {
  textStyle[key] = value;
  if (textEdit) {
    textEdit[key] = value;
    layoutText();
    redrawPreview();
  }
}
function beginText(rect, color) {
  commitText();
  const w = rect.w > 3 ? rect.w : Math.max(24, Math.min(240, art.width - rect.x));
  const h = rect.h > 3 ? rect.h : Math.max(24, Math.min(95, art.height - rect.y));
  textEdit = { ...textStyle, color: textStyle.color || color, x: rect.x, y: rect.y, w, h, angle: 0, value: "" };
  $("#text-color").value = textEdit.color;
  $("#canvas-text").value = "";
  layoutText();
  $("#canvas-text").focus({ preventScroll: true });
  updateHistoryButtons();
}
function commitText() {
  if (!textEdit) return;
  const item = textEdit;
  textEdit = null;
  layoutText();
  if (item.value) {
    checkpoint();
    drawText(ctx, item);
    persist();
  }
  redrawPreview();
  updateHistoryButtons();
}
function cancelText() {
  if (!textEdit) return;
  textEdit = null;
  layoutText();
  redrawPreview();
  updateHistoryButtons();
  art.focus({ preventScroll: true });
}
function initTextControls() {
  const input = $("#canvas-text");
  input.addEventListener("input", () => {
    if (!textEdit) return;
    textEdit.value = input.value;
    redrawPreview();
  });
  input.addEventListener("keydown", event => {
    if (event.key === "Escape" || (event.key === "Enter" && (event.ctrlKey || event.metaKey))) {
      event.preventDefault();
      if (event.key === "Escape") cancelText();
      else { commitText(); art.focus({ preventScroll: true }); }
    }
  });
  $("#text-size").addEventListener("input", event => {
    const value = event.target.valueAsNumber;
    if (value >= 4 && value <= 512) updateTextStyle("size", value);
  });
  $("#text-size").addEventListener("change", () => { $("#text-size").value = textStyle.size; });
  $("#text-family").addEventListener("change", event => updateTextStyle("font", event.target.value));
  $("#text-color").addEventListener("input", event => updateTextStyle("color", event.target.value));
  for (const [id, property] of [["text-bold", "bold"], ["text-italic", "italic"], ["text-background", "opaque"]]) {
    $("#" + id).addEventListener("click", event => {
      updateTextStyle(property, !textStyle[property]);
      event.currentTarget.setAttribute("aria-pressed", String(textStyle[property]));
    });
  }
  for (const handle of document.querySelectorAll("[data-text-handle]")) {
    handle.addEventListener("pointerdown", event => {
      if (!textEdit || event.button !== 0) return;
      event.preventDefault();
      handle.setPointerCapture(event.pointerId);
      textHandleDrag = { ...textEdit, start: pointFor(event, false), pointer: event.pointerId, kind: handle.dataset.textHandle };
    });
    handle.addEventListener("pointermove", event => {
      const data = textHandleDrag;
      if (!data || data.pointer !== event.pointerId || !textEdit) return;
      const point = pointFor(event, false);
      const dx = point.x - data.start.x;
      const dy = point.y - data.start.y;
      const centerX = data.x + data.w / 2;
      const centerY = data.y + data.h / 2;
      if (data.kind === "move") {
        textEdit.x = data.x + dx;
        textEdit.y = data.y + dy;
      } else if (data.kind === "resize") {
        const cosine = Math.cos(data.angle);
        const sine = Math.sin(data.angle);
        const growW = Math.max(12, data.w + dx * cosine + dy * sine) - data.w;
        const growH = Math.max(12, data.h - dx * sine + dy * cosine) - data.h;
        textEdit.w = data.w + growW;
        textEdit.h = data.h + growH;
        textEdit.x = data.x + (growW * cosine - growH * sine - growW) / 2;
        textEdit.y = data.y + (growW * sine + growH * cosine - growH) / 2;
      } else {
        const angle = Math.atan2(point.y - centerY, point.x - centerX) - Math.atan2(data.start.y - centerY, data.start.x - centerX) + data.angle;
        textEdit.angle = event.shiftKey ? Math.round(angle / (Math.PI / 12)) * Math.PI / 12 : angle;
      }
      layoutText();
      redrawPreview();
    });
    handle.addEventListener("lostpointercapture", () => { textHandleDrag = null; });
  }
}
