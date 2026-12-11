"use strict";

const wheelSize = 200;
const wheelCenter = wheelSize / 2;
const ringRadius = 84;
const triangleTop = 56;
const triangleBottom = 162;
const triangleHalfWidth = 55;
let pickerState;
let trianglePixels;

function clampUnit(value) { return Math.min(1, Math.max(0, value)); }

function hueChannels(hue) {
  const sector = hue / 60;
  const next = 1 - Math.abs(sector % 2 - 1);
  return [[1, next, 0], [next, 1, 0], [0, 1, next], [0, next, 1], [next, 0, 1], [1, 0, next]][Math.floor(sector)];
}

function setPickerColor(hex) {
  const [red, green, blue] = rgba(hex).map(channel => channel / 255);
  const max = Math.max(red, green, blue);
  const delta = max - Math.min(red, green, blue);
  if (delta) {
    const sector = max === red ? (green - blue) / delta : max === green ? 2 + (blue - red) / delta : 4 + (red - green) / delta;
    pickerState.hue = (sector * 60 + 360) % 360;
  }
  pickerState.saturation = max ? delta / max : 0;
  pickerState.value = max;
}

function pickerHex() {
  const { hue, saturation, value } = pickerState;
  return rgbHex(...hueChannels(hue).map(channel => Math.round(255 * value * (1 - saturation + saturation * channel))));
}

function readPickerHex() {
  const hex = $("#color-picker-hex").value.trim().replace(/^#/, "").toLowerCase();
  if (/^[0-9a-f]{6}$/.test(hex)) return "#" + hex;
  if (/^[0-9a-f]{3}$/.test(hex)) return "#" + [...hex].map(digit => digit.repeat(2)).join("");
  return null;
}

function drawPickerTriangle(hue) {
  const context = $("#color-wheel canvas").getContext("2d");
  trianglePixels ||= context.createImageData(wheelSize, wheelSize);
  const pixels = trianglePixels.data;
  const [r, g, b] = hueChannels(hue);
  // The triangle blends between the full hue, white and black in HSV space.
  for (let y = triangleTop; y < triangleBottom; y++) {
    const value = (triangleBottom - y - .5) / (triangleBottom - triangleTop);
    const halfWidth = triangleHalfWidth * value;
    const left = wheelCenter - halfWidth;
    for (let x = Math.ceil(left - .5); x < wheelCenter + halfWidth - .5; x++) {
      const saturated = (x + .5 - left) / (2 * triangleHalfWidth);
      const white = value - saturated;
      const offset = (y * wheelSize + x) * 4;
      pixels[offset] = 255 * (white + saturated * r);
      pixels[offset + 1] = 255 * (white + saturated * g);
      pixels[offset + 2] = 255 * (white + saturated * b);
      pixels[offset + 3] = 255;
    }
  }
  context.putImageData(trianglePixels, 0, 0);
}

function updateColorPicker(syncHex = true) {
  const { hue, saturation, value } = pickerState;
  if (pickerState.drawnHue !== hue) {
    drawPickerTriangle(hue);
    pickerState.drawnHue = hue;
  }
  const angle = hue * Math.PI / 180;
  const hueMarker = $("#hue-marker");
  hueMarker.style.left = `${100 * (wheelCenter + Math.sin(angle) * ringRadius) / wheelSize}%`;
  hueMarker.style.top = `${100 * (wheelCenter - Math.cos(angle) * ringRadius) / wheelSize}%`;
  const triangleMarker = $("#triangle-marker");
  triangleMarker.style.left = `${100 * (wheelCenter + (2 * saturation - 1) * triangleHalfWidth * value) / wheelSize}%`;
  triangleMarker.style.top = `${100 * (triangleBottom - value * (triangleBottom - triangleTop)) / wheelSize}%`;
  const hex = pickerHex();
  $("#color-picker-sample").style.setProperty("--sample", hex);
  const input = $("#color-picker-hex");
  if (syncHex) {
    input.value = hex;
    input.setCustomValidity("");
  }
}

function colorPickerCanvasLimit() { return pickerState?.limit || 0; }

function updateColorPickerSwatches() {
  if (!pickerState) return;
  const canvas = currentCanvasColors(pickerState.limit);
  fillPickerSwatches($("#picker-history"), paletteState.recent, "No colors yet");
  fillPickerSwatches($("#picker-canvas"), canvas || [], canvas ? "No colors" : paletteError ? "Unavailable" : "Reading canvas…");
}

function fillPickerSwatches(strip, colors, emptyMessage) {
  const signature = colors.length ? colors.join(",") : emptyMessage;
  if (strip.dataset.signature === signature) return;
  strip.dataset.signature = signature;
  const buttons = document.createDocumentFragment();
  if (!colors.length) {
    const hint = document.createElement("span");
    hint.className = "note";
    hint.textContent = emptyMessage;
    buttons.append(hint);
  }
  for (const color of colors) {
    const button = document.createElement("button");
    button.type = "button";
    button.title = color;
    button.setAttribute("aria-label", "Color " + color);
    button.style.setProperty("--swatch", color);
    button.onclick = () => { setPickerColor(color); updateColorPicker(); };
    buttons.append(button);
  }
  strip.replaceChildren(buttons);
}

function placeColorPicker() {
  const popup = $("#color-picker");
  const rect = pickerState.anchor.getBoundingClientRect();
  const above = rect.top - 6;
  const below = innerHeight - rect.bottom - 6;
  popup.style.maxHeight = `${Math.max(above, below) - 6}px`;
  popup.style.left = `${Math.max(6, Math.min(rect.left, innerWidth - popup.offsetWidth - 6))}px`;
  popup.style.top = `${above >= below ? rect.top - popup.offsetHeight - 6 : rect.bottom + 6}px`;
}

function openColorPicker(anchor, { secondary = false, add = false } = {}) {
  if (pickerState?.anchor === anchor) { closeColorPicker(true); return; }
  closeColorPicker();
  const palette = activePalette();
  pickerState = {
    anchor, secondary, addTo: add ? palette.id : null, hue: 0,
    limit: palette.id === "canvas" ? paletteState.canvasLimit : palette.colors.length || builtInPalettes[0].colors.length,
  };
  $("#color-picker-title").textContent = add ? "Add color" : secondary ? "Secondary color" : "Primary color";
  $("#color-picker-apply").textContent = add ? "Add" : "Apply";
  setPickerColor(secondary ? background : foreground);
  $("#picker-history").scrollLeft = $("#picker-canvas").scrollLeft = 0;
  updateColorPicker();
  updateColorPickerSwatches();
  $("#color-picker").hidden = false;
  anchor.setAttribute("aria-expanded", "true");
  placeColorPicker();
  $("#color-wheel").focus({ preventScroll: true });
  queueCanvasPalette();
}

function closeColorPicker(restoreFocus = false) {
  if (!pickerState) return;
  const { anchor } = pickerState;
  pickerState = null;
  $("#color-picker").hidden = true;
  anchor.setAttribute("aria-expanded", "false");
  if (restoreFocus) anchor.focus({ preventScroll: true });
}

function pickerPoint(wheel, event) {
  const rect = wheel.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * wheelSize / rect.width,
    y: (event.clientY - rect.top) * wheelSize / rect.height,
  };
}

function pickerTriangle(point) {
  const value = clampUnit((triangleBottom - point.y) / (triangleBottom - triangleTop));
  const saturation = value ? (1 + (point.x - wheelCenter) / (triangleHalfWidth * value)) / 2 : pickerState.saturation;
  return { value, saturation };
}

function movePickerPointer(wheel, event) {
  const point = pickerPoint(wheel, event);
  if (pickerState.drag === "hue") {
    pickerState.hue = (Math.atan2(point.x - wheelCenter, wheelCenter - point.y) * 180 / Math.PI + 360) % 360;
  } else {
    const { value, saturation } = pickerTriangle(point);
    pickerState.value = value;
    pickerState.saturation = clampUnit(saturation);
  }
  updateColorPicker();
}

function initColorPicker() {
  const popup = $("#color-picker");
  const wheel = $("#color-wheel");
  const input = $("#color-picker-hex");
  renderIcons(popup);
  for (const strip of popup.querySelectorAll(".picker-swatches")) strip.addEventListener("wheel", scrollPaletteSwatches, { passive: false });
  $("#color-picker-close").onclick = () => closeColorPicker(true);
  input.oninput = () => {
    input.setCustomValidity("");
    const hex = readPickerHex();
    if (hex) { setPickerColor(hex); updateColorPicker(false); }
  };
  popup.onsubmit = event => {
    event.preventDefault();
    const color = readPickerHex();
    if (!color) {
      input.setCustomValidity("Enter a 3- or 6-digit hex color.");
      input.reportValidity();
      return;
    }
    const { secondary, addTo } = pickerState;
    closeColorPicker(true);
    if (addTo) addColorToPalette(addTo, color);
    setColor(color, secondary);
  };
  popup.addEventListener("keydown", event => {
    event.stopPropagation();
    if (event.key === "Escape") {
      event.preventDefault();
      closeColorPicker(true);
    }
  });
  wheel.onkeydown = event => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowDown: -1, ArrowUp: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    if (event.shiftKey) pickerState.hue = (pickerState.hue + step * 3 + 360) % 360;
    else if (["ArrowLeft", "ArrowRight"].includes(event.key)) pickerState.saturation = clampUnit(pickerState.saturation + step * .025);
    else pickerState.value = clampUnit(pickerState.value + step * .025);
    updateColorPicker();
  };
  wheel.onpointerdown = event => {
    if (event.button !== 0 || pickerState.drag) return;
    const point = pickerPoint(wheel, event);
    const radius = Math.hypot(point.x - wheelCenter, point.y - wheelCenter);
    const { saturation } = pickerTriangle(point);
    if (radius >= 72 && radius <= 97) pickerState.drag = "hue";
    else if (point.y >= triangleTop && point.y <= triangleBottom && saturation >= 0 && saturation <= 1) pickerState.drag = "triangle";
    else return;
    pickerState.pointer = event.pointerId;
    wheel.setPointerCapture(event.pointerId);
    movePickerPointer(wheel, event);
  };
  wheel.onpointermove = event => {
    if (pickerState?.drag && pickerState.pointer === event.pointerId) movePickerPointer(wheel, event);
  };
  wheel.onpointerup = wheel.onpointercancel = wheel.onlostpointercapture = event => {
    if (pickerState?.pointer === event.pointerId) {
      pickerState.drag = null;
      pickerState.pointer = null;
    }
  };
  document.addEventListener("pointerdown", event => {
    if (pickerState && !popup.contains(event.target) && !pickerState.anchor.contains(event.target)) {
      closeColorPicker();
      if (event.target === art) event.stopPropagation();
    }
  }, true);
  window.addEventListener("resize", () => { if (pickerState) placeColorPicker(); });
}
