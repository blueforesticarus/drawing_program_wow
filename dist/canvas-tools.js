"use strict";

let sizeDrag;
let floating;
const minimumTextBoxSize = 12;
const textStyle = { size: 24, font: defaultTextFont, bold: false, italic: false, opaque: false };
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
function masked(context, operation, item = selection) {
  if (!item) return operation();
  context.save();
  try {
    const path = new Path2D();
    selectionPath(path, item);
    context.clip(path, "evenodd");
    return operation();
  } finally { context.restore(); }
}
function clearSelection() {
  selection = null;
  if (tool === "select" || tool === "lasso") art.style.cursor = "crosshair";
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
function translateSelection(item, dx, dy) {
  return {
    ...item,
    x: item.x + dx,
    y: item.y + dy,
    points: item.points?.map(({ x, y }) => ({ x: x + dx, y: y + dy })),
  };
}
function paintSelectionMove(context, move) {
  const { source, destination, image, erase } = move;
  masked(context, () => {
    context.fillStyle = erase;
    context.fillRect(source.x, source.y, source.w, source.h);
  }, source);
  context.drawImage(image, destination.x, destination.y);
}
function drawSelectionPreview() {
  if (floating) masked(preview, () => preview.drawImage(floating.image, floating.x, floating.y));
  const moving = gesture?.kind === "move-selection" && gesture.source === selection && gesture.destination !== selection;
  if (moving) paintSelectionMove(preview, gesture);
  if (selection && !playing) {
    const active = moving ? gesture.destination : selection;
    if (!["select", "lasso"].includes(tool)) {
      const shade = new Path2D();
      shade.rect(0, 0, art.width, art.height);
      selectionPath(shade, active);
      preview.fillStyle = "#28233a29";
      preview.fill(shade, "evenodd");
    }
    const outline = new Path2D();
    selectionPath(outline, active);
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
  if (!selection || playing || frameGridOpen || gesture?.kind === "move-selection") { close.hidden = true; return; }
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
function showCornerResizeSize(edge, width, height, original, guide = original) {
  const tip = $("#resize-tooltip");
  const view = viewport.getBoundingClientRect();
  tip.textContent = width + " × " + height + " px";
  tip.hidden = false;
  const { offsetWidth: w, offsetHeight: h } = tip;
  const north = edge.startsWith("n");
  const west = edge.endsWith("w");
  const left = Math.min(original.left, guide.left);
  const top = Math.min(original.top, guide.top);
  const right = Math.max(original.right, guide.right);
  const bottom = Math.max(original.bottom, guide.bottom);
  const clamp = (value, low, high) => Math.max(low, Math.min(value, high));
  const x = clamp(west ? guide.left : guide.right - w, view.left, view.right - w);
  const y = clamp(north ? guide.top : guide.bottom - h, view.top, view.bottom - h);
  const vertical = [x, north ? top - h - 2 : bottom + 2];
  const horizontal = [west ? left - w - 2 : right + 2, y];
  const otherVertical = [x, north ? bottom + 2 : top - h - 2];
  const otherHorizontal = [west ? right + 2 : left - w - 2, y];
  const position = [vertical, horizontal, otherVertical, otherHorizontal].find(([left, top]) =>
    left >= view.left && left + w <= view.right && top >= view.top && top + h <= view.bottom)
    || [x, north ? Math.max(0, view.top - h - 2) : Math.min(innerHeight - h, view.bottom + 2)];
  tip.style.left = position[0] + "px";
  tip.style.top = position[1] + "px";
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
  if (edge.length === 2) showCornerResizeSize(edge, size.width, size.height, image, { left, top, right, bottom });
  else $("#resize-tooltip").hidden = true;
  showDimensions(size.width, size.height);
}
function endResizeGuide() {
  $("#resize-overlay").hidden = true;
  $("#resize-tooltip").hidden = true;
  sizeDrag = null;
  showDimensions();
}
function initResizeHandles() {
  const resizeTooltip = $("#resize-tooltip");
  const hideTooltip = () => { if (!sizeDrag) resizeTooltip.hidden = true; };
  viewport.addEventListener("scroll", hideTooltip, { passive: true });
  for (const handle of document.querySelectorAll(".resize-handle")) {
    const edge = handle.dataset.edge;
    if (edge.length === 2) {
      const showTooltip = () => {
        if (ready && !busy && !playing && !sizeDrag) showCornerResizeSize(edge, art.width, art.height, art.getBoundingClientRect());
      };
      handle.addEventListener("pointerenter", event => { if (event.pointerType !== "touch") showTooltip(); });
      handle.addEventListener("pointerleave", hideTooltip);
      handle.addEventListener("focus", showTooltip);
      handle.addEventListener("blur", hideTooltip);
    }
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
  const settings = workbench.querySelector(".tool-settings");
  const visibleSettings = Array.from(settings.children).filter(control => !control.hidden).length;
  const grid = $("#tools");
  const buttonSize = parseFloat(getComputedStyle(grid).getPropertyValue("--tool-button-size")) || 30;
  const toolHeight = Math.ceil(grid.childElementCount / 2) * (buttonSize + 2) - 2;
  const settingsHeight = tool === "text" ? 110 : visibleSettings * 46 + 10;
  const needed = toolHeight + settingsHeight + 34;
  workbench.classList.toggle("compact-tools", workbench.clientHeight < needed);
}
function textFont(item, scale = 1) {
  const family = textTypeface(item.font).css;
  return (item.italic ? "italic " : "") + (item.bold ? "bold " : "") + item.size * scale + "px " + family;
}
function measureTextBlock(item) {
  ctx.save();
  ctx.font = textFont(item);
  ctx.textBaseline = "alphabetic";
  const lines = item.value.split("\n");
  let left = 0;
  let right = 1;
  for (const line of lines) {
    const metrics = ctx.measureText(line);
    left = Math.max(left, metrics.actualBoundingBoxLeft ?? 0);
    right = Math.max(right, metrics.width, metrics.actualBoundingBoxRight ?? 0);
  }
  const probe = ctx.measureText("Mg");
  const ascent = probe.fontBoundingBoxAscent ?? item.size * .85;
  const descent = probe.fontBoundingBoxDescent ?? item.size * .22;
  const lineHeight = Math.ceil(Math.max(ascent + descent, item.size * 1.2));
  left = Math.ceil(left);
  const width = Math.ceil(right) + left + 1;
  ctx.restore();
  return { lines, left, width, height: lines.length * lineHeight, lineHeight, baseline: ascent + (lineHeight - ascent - descent) / 2 };
}
function refreshTextBox() {
  if (!textEdit) return;
  const item = textEdit;
  item.layout = measureTextBlock(item);
  item.w = Math.max(item.minimumWidth, item.layout.width * item.scaleX);
  item.h = Math.max(item.minimumHeight, item.layout.height * item.scaleY);
  layoutText();
  redrawPreview();
}
function drawText(context, item) {
  if (!item?.value) return;
  masked(context, () => {
    const { layout } = item;
    context.save();
    context.translate(item.x + item.w / 2, item.y + item.h / 2);
    context.rotate(item.angle);
    context.translate(-item.w / 2, -item.h / 2);
    if (item.opaque) {
      context.fillStyle = background;
      context.fillRect(0, 0, item.w, item.h);
    }
    context.scale(item.scaleX, item.scaleY);
    context.textBaseline = "alphabetic";
    context.font = textFont(item);
    context.fillStyle = foreground;
    layout.lines.forEach((line, index) => context.fillText(line, layout.left, layout.baseline + index * layout.lineHeight));
    context.restore();
  });
}
function textSvgElement(tag, attrs) {
  const element = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, value);
  return element;
}
function renderVectorText() {
  const svg = $("#text-preview");
  const hidden = !textEdit?.value || playing;
  svg.toggleAttribute("hidden", hidden);
  if (hidden) return;
  const item = textEdit;
  const layer = $("#text-preview-layer");
  const content = $("#text-preview-content");
  const { layout } = item;
  svg.setAttribute("viewBox", "0 0 " + art.width + " " + art.height);
  if (selection) {
    const { x, y, w, h, points } = selection;
    const path = points
      ? "M" + points.map(point => point.x + "," + point.y).join("L") + "Z"
      : "M" + x + "," + y + "h" + w + "v" + h + "h" + -w + "Z";
    $("#text-selection-mask path").setAttribute("d", path);
    layer.setAttribute("clip-path", "url(#text-selection-mask)");
  } else {
    layer.removeAttribute("clip-path");
  }
  const angle = item.angle * 180 / Math.PI;
  content.setAttribute("transform",
    "translate(" + (item.x + item.w / 2) + "," + (item.y + item.h / 2) + ") rotate(" + angle + ")"
    + " translate(" + -item.w / 2 + "," + -item.h / 2 + ") scale(" + item.scaleX + "," + item.scaleY + ")");
  const nodes = [];
  if (item.opaque) {
    nodes.push(textSvgElement("rect", { width: item.w / item.scaleX, height: item.h / item.scaleY, fill: background }));
  }
  const text = textSvgElement("text", { fill: foreground });
  text.style.font = textFont(item);
  layout.lines.forEach((line, index) => {
    const span = textSvgElement("tspan", { x: layout.left, y: layout.baseline + index * layout.lineHeight });
    span.textContent = line;
    text.append(span);
  });
  nodes.push(text);
  content.replaceChildren(...nodes);
}
function layoutText() {
  const box = $("#text-box");
  box.hidden = !textEdit;
  if (!textEdit) return;
  const { x, y, angle, w, h, scaleX, scaleY, layout } = textEdit;
  Object.assign(box.style, { left: x * zoom + "px", top: y * zoom + "px", width: w * zoom + "px", height: h * zoom + "px", transform: "rotate(" + angle + "rad)" });
  Object.assign($("#canvas-text").style, {
    width: w / scaleX * zoom + "px",
    height: h / scaleY * zoom + "px",
    paddingLeft: layout.left * zoom + "px",
    font: textFont(textEdit, zoom),
    lineHeight: layout.lineHeight * zoom + "px",
    transform: "scale(" + scaleX + "," + scaleY + ")",
    caretColor: foreground,
  });
}
function updateTextStyle(key, value) {
  textStyle[key] = value;
  if (textEdit) {
    textEdit[key] = value;
    refreshTextBox();
  }
}
function beginText(rect) {
  commitText();
  const minimumWidth = rect.w > 3 ? rect.w : Math.max(24, Math.min(160, art.width - rect.x));
  const minimumHeight = rect.h > 3 ? rect.h : Math.max(24, Math.min(32, art.height - rect.y));
  textEdit = {
    ...textStyle, x: rect.x, y: rect.y, angle: 0, value: "",
    minimumWidth, minimumHeight, scaleX: 1, scaleY: 1,
  };
  $("#canvas-text").value = "";
  refreshTextBox();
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
    rememberColors(foreground, ...(item.opaque ? [background] : []));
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
    textEdit.minimumWidth = minimumTextBoxSize;
    textEdit.minimumHeight = minimumTextBoxSize;
    refreshTextBox();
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
        const growW = Math.max(minimumTextBoxSize, data.w + dx * cosine + dy * sine) - data.w;
        const growH = Math.max(minimumTextBoxSize, data.h - dx * sine + dy * cosine) - data.h;
        textEdit.w = data.w + growW;
        textEdit.h = data.h + growH;
        if (textEdit.value.trim()) {
          textEdit.scaleX = textEdit.w / data.layout.width;
          textEdit.scaleY = textEdit.h / data.layout.height;
          textEdit.minimumWidth = 0;
          textEdit.minimumHeight = 0;
        } else {
          textEdit.minimumWidth = textEdit.w;
          textEdit.minimumHeight = textEdit.h;
        }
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
