"use strict";

// Sheet coordinates stay stable for uploaded themes. New icons can use the empty cells.
const iconNames = [
  "pencil", "brush", "spray", "eraser", "picker", "magnifier", "hand", "file",
  "theme", "download", "undo", "redo", "save", "library", "local", "plus",
  "minus", "clear", "close", "swap", "keyboard", "fit", "play", "pause",
  "prev", "next", "lightbox", "frame-grid", "move", "rotate", "resize", "check",
  "more", "fill", "select", "lasso", "text", "line", "curve", "rectangle",
  "rounded", "ellipse", "polygon",
];
const iconColumns = 8;
const iconRows = 6;
const defaultIconSheet = "icons.png";
const iconImageExtensions = {
  "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp",
  "image/gif": "gif", "image/svg+xml": "svg",
};
const iconMimeTypes = { ...iconImageExtensions, "image/x-icon": "ico", "image/vnd.microsoft.icon": "ico" };

function renderIcons(root = document) {
  for (const element of root.querySelectorAll("[data-icon]")) {
    const index = iconNames.indexOf(element.dataset.icon);
    if (index < 0) continue;
    const sprite = document.createElement("span");
    sprite.className = "icon-sprite";
    sprite.setAttribute("aria-hidden", "true");
    sprite.style.setProperty("--sprite-x", `${(index % iconColumns) * 100 / (iconColumns - 1)}%`);
    sprite.style.setProperty("--sprite-y", `${Math.floor(index / iconColumns) * 100 / (iconRows - 1)}%`);
    sprite.style.setProperty("--sprite-size", `${100 * iconColumns}% ${100 * iconRows}%`);
    element.replaceChildren(sprite);
  }
}

function iconDataURL(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function iconDataBlob(url) {
  const match = /^data:([^;]+);base64,/i.exec(url);
  const type = match?.[1].toLowerCase();
  if (!Object.hasOwn(iconMimeTypes, type)) throw new Error("Unsupported image");
  const bytes = atob(url.slice(match[0].length));
  const buffer = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) buffer[i] = bytes.charCodeAt(i);
  return new Blob([buffer], { type });
}

async function loadIconImage(source) {
  const url = typeof source === "string" ? source : URL.createObjectURL(source);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  } finally {
    if (typeof source !== "string") URL.revokeObjectURL(url);
  }
}

async function readIconSheet(source) {
  const blob = typeof source === "string" ? iconDataBlob(source) : source;
  if (!(blob instanceof Blob) || !Object.hasOwn(iconImageExtensions, blob.type)) throw new Error("Unsupported sprite sheet");
  const image = await loadIconImage(blob);
  if (!image.naturalWidth || !image.naturalHeight) throw new Error("Empty sprite sheet");
  return { blob, width: image.naturalWidth, height: image.naturalHeight };
}

async function migrateIconSheet(icons, color) {
  const replacements = await Promise.all(iconNames.map(async (name, index) => {
    if (typeof icons[name] !== "string") return null;
    try { return { index, image: await loadIconImage(iconDataBlob(icons[name])) }; }
    catch { return null; }
  }));
  if (replacements.every(cell => !cell)) return null;

  const tile = 96;
  const canvas = document.createElement("canvas");
  canvas.width = iconColumns * tile;
  canvas.height = iconRows * tile;
  const context = canvas.getContext("2d");
  context.imageSmoothingEnabled = false;
  context.drawImage(await loadIconImage(defaultIconSheet), 0, 0, canvas.width, canvas.height);
  context.globalCompositeOperation = "source-in";
  context.fillStyle = color;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.globalCompositeOperation = "source-over";
  for (const cell of replacements) {
    if (!cell) continue;
    const { index, image } = cell;
    const x = (index % iconColumns) * tile;
    const y = Math.floor(index / iconColumns) * tile;
    const scale = tile / Math.max(image.naturalWidth, image.naturalHeight);
    const width = image.naturalWidth * scale;
    const height = image.naturalHeight * scale;
    context.clearRect(x, y, tile, tile);
    context.drawImage(image, x + (tile - width) / 2, y + (tile - height) / 2, width, height);
  }
  const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
  return blob && { blob, width: canvas.width, height: canvas.height };
}
