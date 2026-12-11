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
let paletteState;
let canvasColors = [];
let paletteWorker;
let paletteFrame = 0;
let paletteJob = false;
let paletteRevision = 0;
let paletteError = false;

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
      .map(({ id, name, colors }) => ({ id, name: name.trim().slice(0, 60), colors: cleanColors(colors) })),
  };
  paletteState.active = activePalette().id;
  renderPalette();
  $("#palette").addEventListener("wheel", event => {
    const strip = event.currentTarget;
    if (strip.scrollWidth <= strip.clientWidth || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
    event.preventDefault();
    strip.scrollLeft += event.deltaY;
  }, { passive: false });
}
function renderPalette() {
  const palette = activePalette();
  const toggle = $("#palette-toggle");
  toggle.textContent = palette.name;
  toggle.title = "Choose palette · " + palette.name;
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
  if (id === "canvas") refreshCanvasPalette();
}
function showPalettes() {
  showModal("Palettes", `
    <div id="palette-options" class="palette-options"></div>
    <div class="field"><label for="palette-name">New palette name</label>
      <div class="palette-create"><input id="palette-name" maxlength="60" required autocomplete="off">
        <button class="button" type="submit" aria-label="Create palette" title="Create palette"><span data-icon="plus"></span></button></div>
    </div>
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
    $(palette.id === "canvas" || palette.id === "history" ? "#palette-generated-options" : "#palette-options").append(button);
  }
  const nameField = $("#palette-name");
  nameField.oninput = () => nameField.setCustomValidity("");
  $("#modal-form").onsubmit = event => {
    event.preventDefault();
    const name = nameField.value.trim();
    if (!name || allPalettes().some(palette => palette.name.toLowerCase() === name.toLowerCase())) {
      nameField.setCustomValidity(name ? "Choose a name that is not already in use." : "Enter a palette name.");
      nameField.reportValidity();
      return;
    }
    const id = "custom-" + newId();
    paletteState.custom.push({ id, name, colors: [] });
    selectPalette(id);
    modal.close();
  };
}
function addPaletteColor() {
  const palette = paletteState.custom.find(item => item.id === paletteState.active);
  if (!palette) { chooseColor(false); return; }
  showModal("Add palette color", '<div class="field"><label for="palette-color">Color</label><input id="palette-color" name="color" type="color"></div>', {
    label: "Add color", onSubmit: values => {
      const color = values.get("color");
      if (!palette.colors.includes(color)) {
        palette.colors.push(color);
        savePalettes();
        renderPalette();
      }
      setColor(color);
    },
  });
  $("#palette-color").value = foreground;
}

function refreshCanvasPalette() {
  if (paletteState.active !== "canvas" || !current) return;
  paletteRevision++;
  queueCanvasPalette();
}
function queueCanvasPalette() {
  if (paletteJob || paletteFrame || paletteError || paletteState.active !== "canvas") return;
  paletteFrame = requestAnimationFrame(() => {
    paletteFrame = 0;
    if (paletteState.active !== "canvas") return;
    try {
      if (!paletteWorker) {
        paletteWorker = new Worker("palette-worker.js");
        paletteWorker.onmessage = ({ data }) => {
          paletteJob = false;
          if (paletteState.active !== "canvas") return;
          if (data.revision !== paletteRevision) { queueCanvasPalette(); return; }
          canvasColors = data.colors;
          renderPalette();
        };
        paletteWorker.onerror = () => {
          paletteWorker.terminate();
          paletteWorker = null;
          paletteJob = false;
          paletteError = true;
          if (paletteState.active === "canvas") renderPalette();
        };
      }
      const pixels = capture().data;
      paletteJob = true;
      paletteWorker.postMessage({ pixels, limit: paletteState.canvasLimit, revision: paletteRevision }, [pixels.buffer]);
    } catch {
      paletteJob = false;
      paletteError = true;
      renderPalette();
    }
  });
}
