"use strict";

const builtInPalettes = [
  { id: "classic", name: "Classic", colors: [
    "#000000","#ffffff","#808080","#c0c0c0","#800000","#ff0000","#a52a2a","#ffa500",
    "#808000","#ffff00","#008000","#00ff00","#008080","#00ffff","#000080","#0000ff",
    "#800080","#ff00ff",
  ] },
  { id: "pastel", name: "Pastel", colors: [
    "#28223b","#ffffff","#4b4455","#e7e2eb","#77717f","#b3adb9","#9d343f","#f19b92",
    "#e14657","#f7c4cd","#e77e40","#f8cf9a","#eebb40","#f8e9ac","#698033","#c9dd9d",
    "#288355","#8fd8ac","#238387","#91e0db","#345cae","#a2baf0","#5846a5","#c7b6f0",
    "#85498d","#e5addc","#8d593d","#d8b69d","#000000","#c0c0c0",
  ] },
];
const paletteNameLimit = 60;
let paletteState;
let canvasColors = [];
let paletteWorker;
let paletteFrame = 0;
let paletteJob = false;
let paletteRevision = 0;
let paletteError = false;
let paletteResult;

function cleanColors(colors) {
  return [...new Set((Array.isArray(colors) ? colors : []).filter(color => typeof color === "string" && /^#[\da-f]{6}$/i.test(color)).map(color => color.toLowerCase()))];
}
function allPalettes() {
  return [...builtInPalettes,
    { id: "canvas", name: "Canvas", colors: canvasColors },
    { id: "history", name: "History", colors: paletteState.recent },
    ...paletteState.custom];
}
function activePalette() {
  return allPalettes().find(palette => palette.id === paletteState.active) || builtInPalettes[0];
}
function savePalettes() {
  if (!store.set("pixel-desk:palettes", paletteState)) notify("The palettes could not be saved on this device.");
}
function initPalettes() {
  const saved = store.get("pixel-desk:palettes");
  paletteState = {
    active: saved?.active,
    recent: cleanColors(saved?.recent),
    canvasLimit: Number.isSafeInteger(saved?.canvasLimit) && saved.canvasLimit > 0 ? saved.canvasLimit : builtInPalettes[0].colors.length,
    custom: (Array.isArray(saved?.custom) ? saved.custom : [])
      .filter(palette => typeof palette?.id === "string" && palette.id.startsWith("custom-") && typeof palette.name === "string" && palette.name.trim())
      .map(({ id, name, colors }) => ({ id, name: name.trim().slice(0, paletteNameLimit), colors: cleanColors(colors) })),
  };
  paletteState.active = activePalette().id;
  renderPalette();
  $("#palette").addEventListener("wheel", scrollPaletteSwatches, { passive: false });
}
function scrollPaletteSwatches(event) {
  const strip = event.currentTarget;
  if (strip.scrollWidth <= strip.clientWidth || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
  event.preventDefault();
  strip.scrollLeft += event.deltaY;
}
function updatePaletteLabel(palette) {
  const toggle = $("#palette-toggle");
  toggle.textContent = palette.name;
  toggle.title = "Choose palette · " + palette.name;
}
function renderPalette() {
  const palette = activePalette();
  updatePaletteLabel(palette);
  const strip = $("#palette");
  const focusedColor = strip.contains(document.activeElement) ? document.activeElement.dataset.color : null;
  const swatches = document.createDocumentFragment();
  for (const color of palette.colors) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.color = color;
    button.title = color + " · Right-click for secondary";
    button.setAttribute("aria-label", "Color " + color);
    button.style.setProperty("--swatch", color);
    swatches.append(button);
  }
  strip.replaceChildren(swatches);
  if (focusedColor) strip.querySelector(`[data-color="${focusedColor}"]`)?.focus({ preventScroll: true });
  const empty = $("#palette-empty");
  empty.hidden = palette.colors.length > 0;
  empty.textContent = palette.id === "history" ? "No colors used yet" : palette.id === "canvas"
    ? (paletteError ? "Canvas colors unavailable" : "Reading canvas…") : "Use + to add colors";
}
function rememberColors(...colors) {
  const latest = cleanColors(colors);
  if (!latest.length || latest.every((color, index) => paletteState.recent[index] === color)) return;
  paletteState.recent = [...latest, ...paletteState.recent.filter(color => !latest.includes(color))];
  savePalettes();
  if (paletteState.active === "history") renderPalette();
}
function selectPalette(id) {
  if (id === "canvas" && paletteState.active !== "canvas") {
    paletteState.canvasLimit = activePalette().colors.length || builtInPalettes[0].colors.length;
    canvasColors = [];
  }
  paletteState.active = id;
  savePalettes();
  $("#palette").scrollLeft = 0;
  renderPalette();
  if (id === "canvas") queueCanvasPalette();
}
function createCustomPalette(colors = []) {
  const used = new Set(allPalettes().map(palette => palette.name.toLowerCase()));
  let number = paletteState.custom.length + 1;
  while (used.has(`palette ${number}`)) number++;
  const id = "custom-" + newId();
  paletteState.custom.push({ id, name: `Palette ${number}`, colors });
  selectPalette(id);
}
function showPalettes() {
  showModal("Palettes", `
    <div id="palette-options" class="palette-options"></div>
    <section class="palette-custom" aria-label="Custom palettes">
      <div id="palette-custom-options"></div>
      <button id="create-palette" class="button" type="button" aria-label="Create palette"><span data-icon="plus"></span>New palette</button>
    </section>
    <p class="note">Use + beside a custom palette to add colors.</p>
    <section class="palette-generated" aria-label="Canvas and history">
      <div id="palette-generated-options" class="palette-options"></div>
      <p class="note">Canvas uses the current palette’s swatch count as its limit.</p>
    </section>`);
  for (const palette of allPalettes()) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "button";
    button.textContent = palette.name;
    button.setAttribute("aria-pressed", String(palette.id === paletteState.active));
    button.onclick = () => { selectPalette(palette.id); modal.close(); };
    if (palette.id.startsWith("custom-")) {
      $("#palette-custom-options").append(customPaletteRow(palette, button));
    } else {
      $(palette.id === "canvas" || palette.id === "history" ? "#palette-generated-options" : "#palette-options").append(button);
    }
  }
  renderIcons($("#palette-custom-options"));
  $("#create-palette").onclick = () => {
    createCustomPalette();
    modal.close();
  };
}
function customPaletteRow(palette, select) {
  const row = document.createElement("div");
  row.className = "palette-entry";
  select.classList.add("palette-name");
  row.append(select);
  row.insertAdjacentHTML("beforeend", `
    <button class="button palette-edit" type="button" data-rename><span data-icon="pencil"></span></button>
    <button class="button palette-edit" type="button" data-delete><span data-icon="close"></span></button>`);
  const rename = row.querySelector("[data-rename]");
  const remove = row.querySelector("[data-delete]");
  function labelButtons() {
    select.textContent = select.title = palette.name;
    rename.setAttribute("aria-label", rename.title = "Rename " + palette.name);
    remove.setAttribute("aria-label", remove.title = "Delete " + palette.name);
  }
  labelButtons();
  rename.onclick = () => {
    const input = document.createElement("input");
    input.type = "text";
    input.className = "inline-name";
    input.maxLength = paletteNameLimit;
    input.value = palette.name;
    input.setAttribute("aria-label", "Palette name");
    input.enterKeyHint = "done";
    input.title = "Enter to save · Esc to cancel";
    select.replaceWith(input);
    rename.disabled = true;
    function finish(save, restoreFocus) {
      if (!row.contains(input)) return;
      const name = input.value.trim();
      const taken = allPalettes().some(other => other.id !== palette.id && other.name.toLowerCase() === name.toLowerCase());
      if (save && name && !taken && name !== palette.name) {
        palette.name = name;
        savePalettes();
        labelButtons();
        if (paletteState.active === palette.id) updatePaletteLabel(palette);
      } else if (save && restoreFocus && (!name || taken)) {
        input.setCustomValidity(name ? "Choose a name that is not already in use." : "Enter a palette name.");
        input.reportValidity();
        return;
      }
      input.onblur = null;
      input.replaceWith(select);
      rename.disabled = false;
      if (restoreFocus) rename.focus({ preventScroll: true });
    }
    input.oninput = () => input.setCustomValidity("");
    input.onblur = () => finish(true, false);
    input.onkeydown = event => {
      if (event.isComposing || !["Enter", "Escape"].includes(event.key)) return;
      event.preventDefault();
      event.stopPropagation();
      finish(event.key === "Enter", true);
    };
    input.focus({ preventScroll: true });
    input.select();
  };
  remove.onclick = () => {
    row.innerHTML = `<span class="palette-name" title=""></span>
      <button class="button" type="button" data-cancel>Cancel</button>
      <button class="button danger" type="button" data-confirm>Delete</button>`;
    const prompt = row.querySelector(".palette-name");
    prompt.textContent = prompt.title = `Delete ${palette.name}?`;
    const cancel = row.querySelector("[data-cancel]");
    cancel.onclick = () => {
      row.replaceChildren(select, rename, remove);
      remove.focus({ preventScroll: true });
    };
    row.querySelector("[data-confirm]").onclick = () => {
      paletteState.custom = paletteState.custom.filter(item => item.id !== palette.id);
      if (paletteState.active === palette.id) selectPalette("classic");
      else savePalettes();
      showPalettes();
      $("#create-palette").focus({ preventScroll: true });
    };
    cancel.focus({ preventScroll: true });
  };
  return row;
}
function addColorToPalette(id, color) {
  const palette = allPalettes().find(item => item.id === id);
  if (!palette) return;
  if (!palette.id.startsWith("custom-")) {
    createCustomPalette(cleanColors([...palette.colors, color]));
  } else if (!palette.colors.includes(color)) {
    palette.colors.push(color);
    savePalettes();
    if (paletteState.active === id) renderPalette();
  }
}

function currentCanvasColors(limit) {
  if (paletteResult?.revision !== paletteRevision || paletteResult.limit < limit) return null;
  return paletteResult.colors.slice(0, limit);
}

function refreshCanvasPalette() {
  if (!current) return;
  paletteRevision++;
  updateColorPickerSwatches();
  queueCanvasPalette();
}
function canvasPaletteDemand() {
  return Math.max(paletteState.active === "canvas" ? paletteState.canvasLimit : 0, colorPickerCanvasLimit());
}
function queueCanvasPalette() {
  const demand = canvasPaletteDemand();
  if (!current || !demand || paletteError) return;
  const colors = currentCanvasColors(demand);
  if (colors) {
    if (paletteState.active === "canvas") {
      canvasColors = colors.slice(0, paletteState.canvasLimit);
      renderPalette();
    }
    updateColorPickerSwatches();
    return;
  }
  if (paletteJob || paletteFrame) return;
  paletteFrame = requestAnimationFrame(() => {
    paletteFrame = 0;
    const limit = canvasPaletteDemand();
    if (!limit) return;
    try {
      if (!paletteWorker) {
        paletteWorker = new Worker("palette-worker.js");
        paletteWorker.onmessage = ({ data }) => {
          paletteJob = false;
          if (data.revision === paletteRevision) paletteResult = data;
          queueCanvasPalette();
        };
        paletteWorker.onerror = () => {
          paletteWorker.terminate();
          paletteWorker = null;
          paletteJob = false;
          paletteError = true;
          if (paletteState.active === "canvas") renderPalette();
          updateColorPickerSwatches();
        };
      }
      const pixels = capture().data;
      paletteJob = true;
      paletteWorker.postMessage({ pixels, limit, revision: paletteRevision }, [pixels.buffer]);
    } catch {
      paletteJob = false;
      paletteError = true;
      if (paletteState.active === "canvas") renderPalette();
      updateColorPickerSwatches();
    }
  });
}
