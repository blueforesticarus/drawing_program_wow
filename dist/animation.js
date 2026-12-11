"use strict";

const defaultSpeed = 12;
let playing = false;
let playWait;
let playGeneration = 0;
let lightboxOn = false;
let lightboxPercent = 75;
let lightboxGeneration = 0;
let frameGridOpen = false;
let blankCache;
let blankThumb;
let lightboxDrag;
let renderedStripLength = -1;

function whiteImage(width, height) {
  if (blankCache?.width === width && blankCache?.height === height) return blankCache.image;
  const canvas = makeCanvas(width, height);
  const context = canvas.getContext("2d");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, width, height);
  blankCache = { width, height, image: canvas.toDataURL("image/png") };
  return blankCache.image;
}
function frameAt(frames, index) {
  for (let i = index; i >= 0; i--) {
    if (frames[i]?.image) return frames[i];
  }
  return {};
}
function frameSource(record, index) {
  return frameAt(record.frames, index).image || whiteImage(record.width, record.height);
}
function frameThumb(record, index) {
  const frame = frameAt(record.frames, index);
  return frame.thumb || frame.image || (blankThumb ||= whiteImage(1, 1));
}
function frameRecord(record) {
  if (record.frames?.length) return record;
  const { image, ...rest } = record;
  return {
    ...rest, activeFrame: 0, fps: defaultSpeed,
    frames: [image && image !== whiteImage(record.width, record.height) ? { image, thumb: record.thumb, hold: 1 } : { hold: 1 }],
  };
}
function captureFrame(record) {
  const index = record.activeFrame;
  const image = art.toDataURL("image/png");
  const previous = frameSource(record, index - 1);
  return record.frames.map((frame, i) => {
    if (i !== index) return frame;
    return image === previous ? { hold: frame.hold } : { hold: frame.hold, image, thumb: thumbnail() };
  });
}
function clearFrame() {
  pauseFrames(false);
  commitTransient();
  if (frameSource(current, current.activeFrame) === whiteImage(art.width, art.height)) return;
  checkpoint();
  paintBackground("#fff");
  rememberColors("#ffffff");
  persist();
}
async function paintFrame(record, index) {
  const image = frameAt(record.frames, index).image;
  const bitmap = image ? await decode(image) : null;
  ctx.clearRect(0, 0, art.width, art.height);
  paintBackground("#fff");
  if (bitmap) ctx.drawImage(bitmap, 0, 0);
}
async function selectFrame(index, { fromPlayback = false, force = false } = {}) {
  if (!ready || !current || busy || index < 0 || index >= current.frames.length) return false;
  if (!fromPlayback) {
    pauseFrames(false);
    commitTransient();
    if (frameGridOpen) toggleFrameGrid(false);
  }
  if (!force && index === current.activeFrame) {
    if (!fromPlayback) persist({ metadataOnly: true });
    return true;
  }
  const record = current;
  busy = true;
  try {
    await paintFrame(record, index);
    current = { ...current, activeFrame: index };
    if (fromPlayback) {
      renderTimeline();
      if (!playing) refreshCanvasPalette();
    } else persist({ metadataOnly: true, pixelsChanged: true });
    redrawPreview();
    void drawLightbox();
    return true;
  } catch {
    notify("This frame could not be opened.");
    if (fromPlayback) pauseFrames(false);
    return false;
  } finally {
    busy = false;
  }
}
async function editFrames(operation, index) {
  if (!ready || busy || !current) return;
  pauseFrames(false);
  commitTransient();
  const old = current.frames;
  if (operation === "delete" && old.length === 1) return;
  checkpoint();
  const frames = old.slice();
  let active;
  if (operation === "delete") {
    frames.splice(index, 1);
    active = index < current.activeFrame ? current.activeFrame - 1 : Math.min(current.activeFrame, frames.length - 1);
  } else {
    frames.splice(index + 1, 0, { hold: 1 });
    active = index + 1;
  }
  current = { ...current, frames };
  await selectFrame(active, { force: true });
}
function seekFrame(delta, keyframe = false) {
  if (!current || busy) return;
  pauseFrames(false);
  let index = current.activeFrame;
  const frames = current.frames;
  for (let i = 0; i < frames.length; i++) {
    index = (index + delta + frames.length) % frames.length;
    if (!keyframe || frames[index].image) { void selectFrame(index); return; }
  }
  persist({ metadataOnly: true });
}
function pauseFrames(save = true) {
  clearTimeout(playWait?.timer);
  playWait = null;
  if (!playing) return;
  playing = false;
  playGeneration += 1;
  refreshCanvasPalette();
  if (save && current && !busy) persist({ metadataOnly: true });
  else renderTimeline();
  redrawPreview();
  void drawLightbox();
}
function schedulePlayback(tick, delay = current.frames[current.activeFrame].hold * 1000 / current.fps) {
  const timer = setTimeout(() => {
    playWait = null;
    void tick();
  }, delay);
  playWait = { timer, tick, deadline: performance.now() + delay };
}
function playFrames() {
  if (playing) { pauseFrames(); return; }
  if (busy || !current || current.frames.length < 2) return;
  commitTransient();
  toggleFrameGrid(false);
  playing = true;
  const generation = ++playGeneration;
  hideFramePreview();
  renderTimeline();
  redrawPreview();
  void drawLightbox();
  const tick = async () => {
    if (!playing || generation !== playGeneration) return;
    const index = (current.activeFrame + 1) % current.frames.length;
    if (await selectFrame(index, { fromPlayback: true }) && playing && generation === playGeneration) schedulePlayback(tick);
  };
  schedulePlayback(tick);
}
function syncPlaybackSpeed() {
  if (current) $("#frame-speed").value = String(Number(current.fps.toFixed(3)));
}
function setPlaybackSpeed(speed) {
  if (!current || (busy && !playing) || !Number.isFinite(speed) || speed < 1 || speed > 100 || speed === current.fps) return;
  if (playWait) {
    const { timer, tick, deadline } = playWait;
    const remaining = Math.max(0, deadline - performance.now()) * current.fps / speed;
    clearTimeout(timer);
    schedulePlayback(tick, remaining);
  }
  current = { ...current, fps: speed };
  persist({ metadataOnly: true });
}
function playbackSpeedStep(key) {
  if (key === "+" || key === "=") return 1;
  if (key === "-" || key === "−") return -1;
  return 0;
}
function stepPlaybackSpeed(step) {
  if (!current) return;
  setPlaybackSpeed(Math.min(100, Math.max(1, current.fps + step)));
  syncPlaybackSpeed();
}
function timelineButton(index) {
  const button = document.createElement("button");
  button.className = "frame-slot";
  button.dataset.frame = String(index);
  const bar = document.createElement("span");
  bar.className = "frame-bar";
  const number = document.createElement("span");
  number.textContent = index + 1;
  button.append(bar, number);
  return button;
}
function keepFrameVisible(button) {
  if (!button) return;
  const parent = $("#frame-strip");
  const frame = button.getBoundingClientRect();
  const strip = parent.getBoundingClientRect();
  if (frame.left < strip.left) parent.scrollLeft += frame.left - strip.left;
  if (frame.right > strip.right) parent.scrollLeft += frame.right - strip.right;
}
function renderTimeline() {
  if (!current?.frames?.length) return;
  const strip = $("#frame-strip");
  const frames = current.frames;
  const existingFocus = strip.contains(document.activeElement) ? document.activeElement.dataset.frame : null;
  if (renderedStripLength !== frames.length) {
    strip.replaceChildren(...frames.map((_, index) => timelineButton(index)));
    const add = document.createElement("button");
    add.className = "frame-slot is-add";
    add.dataset.frame = "add";
    add.title = "Add a hold frame";
    add.setAttribute("aria-label", add.title);
    const empty = document.createElement("span");
    empty.className = "frame-bar";
    add.append(empty);
    strip.append(add);
    renderedStripLength = frames.length;
    if (existingFocus !== null) strip.querySelector('[data-frame="' + existingFocus + '"]')?.focus({ preventScroll: true });
  }
  for (let i = 0; i < frames.length; i++) {
    const button = strip.children[i];
    const frame = frames[i];
    button.classList.toggle("is-key", Boolean(frame.image));
    button.setAttribute("aria-current", String(i === current.activeFrame));
    button.setAttribute("aria-label", "Frame " + (i + 1) + (frame.image ? ", keyframe" : ", held frame") + (frame.hold > 1 ? ", hold " + frame.hold : ""));
  }
  keepFrameVisible(strip.children[current.activeFrame]);
  if (document.activeElement !== $("#frame-speed")) syncPlaybackSpeed();
  $("#frame-hold").value = current.frames[current.activeFrame].hold;
  const play = $("#play-button");
  const playIcon = play.querySelector("[data-icon]");
  const icon = playing ? "pause" : "play";
  if (playIcon.dataset.icon !== icon) {
    playIcon.dataset.icon = icon;
    renderIcons(play);
  }
  play.setAttribute("aria-label", playing ? "Pause animation" : "Play animation");
  play.disabled = frames.length < 2;
  $("#delete-frame").disabled = frames.length < 2;
  $(".stage").classList.toggle("is-playing", playing);
  if (frameGridOpen) renderFrameGrid();
}
function renderFrameGrid() {
  const grid = $("#frame-grid");
  grid.replaceChildren();
  current.frames.forEach((frame, index) => {
    const button = document.createElement("button");
    button.className = "grid-frame";
    button.dataset.gridFrame = index;
    if (current.activeFrame === index) button.setAttribute("aria-current", "true");
    const image = new Image();
    image.alt = "";
    image.src = frameThumb(current, index);
    const label = document.createElement("span");
    label.textContent = "Frame " + (index + 1) + (frame.image ? "" : " · hold") + (frame.hold === 1 ? "" : " ×" + frame.hold);
    button.append(image, label);
    grid.append(button);
  });
}
function toggleFrameGrid(open = !frameGridOpen) {
  if (!current) return;
  frameGridOpen = open;
  if (open) {
    pauseFrames(false);
    commitTransient();
    renderFrameGrid();
  }
  $("#frame-grid").hidden = !open;
  $("#frame-grid-toggle").setAttribute("aria-pressed", String(open));
}
function hideFramePreview() { $("#frame-preview").hidden = true; }
function showFramePreview(button) {
  if (!button || !current || playing || button.dataset.frame === "add") return;
  const index = Number(button.dataset.frame);
  const frame = current.frames[index];
  if (!frame) return;
  const preview = $("#frame-preview");
  preview.querySelector("img").src = frameThumb(current, index);
  preview.querySelector("span").textContent = "Frame " + (index + 1) + (frame.image ? " · keyframe" : " · held") + (frame.hold > 1 ? " ×" + frame.hold : "");
  preview.hidden = false;
  const rect = button.getBoundingClientRect();
  preview.style.left = Math.max(4, Math.min(rect.left, innerWidth - preview.offsetWidth - 4)) + "px";
  preview.style.top = rect.top - preview.offsetHeight - 4 + "px";
}
async function drawLightbox() {
  const layer = $("#lightbox-layer");
  const context = layer.getContext("2d");
  const generation = ++lightboxGeneration;
  context.clearRect(0, 0, layer.width, layer.height);
  if (!current || !lightboxOn || !lightboxPercent || playing || !current.activeFrame) return;
  const active = frameAt(current.frames, current.activeFrame).image;
  const images = current.frames.slice(0, current.activeFrame).filter(frame => frame.image && frame.image !== active);
  const ghosts = await Promise.all(images.map(frame => decode(frame.image).catch(() => null)));
  if (generation !== lightboxGeneration) return;
  context.globalAlpha = lightboxPercent / 100;
  context.globalCompositeOperation = "multiply";
  for (const ghost of ghosts) if (ghost) context.drawImage(ghost, 0, 0);
  context.globalCompositeOperation = "source-over";
  context.globalAlpha = 1;
}
function adjustLightbox(percent, enabled = lightboxOn, save = true) {
  lightboxPercent = Math.max(0, Math.min(100, Math.round(percent)));
  lightboxOn = enabled;
  $("#lightbox-opacity").value = lightboxPercent;
  $("#lightbox-toggle").setAttribute("aria-pressed", String(enabled));
  if (save) store.set("pixel-desk:lightbox", { enabled, percent: lightboxPercent });
  void drawLightbox();
}
function initTimeline() {
  const saved = store.get("pixel-desk:lightbox");
  adjustLightbox(Number.isFinite(saved?.percent) ? saved.percent : 75, saved?.enabled === true, false);
  const strip = $("#frame-strip");
  strip.addEventListener("click", event => {
    const button = event.target.closest("[data-frame]");
    if (!button || !current || busy) return;
    dismissMenu();
    hideFramePreview();
    if (button.dataset.frame === "add") void editFrames("insert", current.frames.length - 1);
    else if (event.shiftKey) void editFrames("insert", Number(button.dataset.frame));
    else void selectFrame(Number(button.dataset.frame));
  });
  strip.addEventListener("contextmenu", event => {
    const button = event.target.closest("[data-frame]");
    if (!button || !current || button.dataset.frame === "add") return;
    event.preventDefault();
    hideFramePreview();
    void editFrames("delete", Number(button.dataset.frame));
  });
  strip.addEventListener("pointerover", event => {
    if (event.pointerType !== "touch") showFramePreview(event.target.closest("[data-frame]"));
  });
  strip.addEventListener("pointerout", event => {
    if (event.target.closest("[data-frame]") !== event.relatedTarget?.closest?.("[data-frame]")) hideFramePreview();
  });
  strip.addEventListener("scroll", hideFramePreview, { passive: true });
  $("#frame-grid").addEventListener("click", event => {
    const button = event.target.closest("[data-grid-frame]");
    if (button) void selectFrame(Number(button.dataset.gridFrame));
  });
  $("#frame-grid").addEventListener("contextmenu", event => {
    const button = event.target.closest("[data-grid-frame]");
    if (!button) return;
    event.preventDefault();
    void editFrames("delete", Number(button.dataset.gridFrame));
  });
  const speedInput = $("#frame-speed");
  speedInput.addEventListener("input", () => setPlaybackSpeed(speedInput.valueAsNumber));
  speedInput.addEventListener("change", () => {
    setPlaybackSpeed(speedInput.valueAsNumber);
    syncPlaybackSpeed();
  });
  speedInput.addEventListener("keydown", event => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
    const step = playbackSpeedStep(event.key);
    if (step) {
      event.preventDefault();
      stepPlaybackSpeed(step);
    } else if (event.key === "Enter") {
      event.preventDefault();
      setPlaybackSpeed(speedInput.valueAsNumber);
      syncPlaybackSpeed();
    }
  });
  for (const button of document.querySelectorAll("[data-fps-step]")) {
    button.addEventListener("click", () => stepPlaybackSpeed(Number(button.dataset.fpsStep)));
  }
  $("#frame-hold").addEventListener("change", event => {
    if (!current || busy) return;
    const hold = event.target.valueAsNumber;
    if (Number.isInteger(hold) && hold >= 1 && hold <= 600) {
      checkpoint();
      current = { ...current, frames: current.frames.map((frame, index) => index === current.activeFrame ? { ...frame, hold } : frame) };
      persist({ metadataOnly: true });
    } else renderTimeline();
  });
  $("#lightbox-opacity").addEventListener("input", event => {
    if (event.target.value !== "") adjustLightbox(Number(event.target.value));
  });
  $("#lightbox-opacity").addEventListener("change", () => { $("#lightbox-opacity").value = lightboxPercent; });
  const lightbox = $("#lightbox-toggle");
  lightbox.addEventListener("pointerdown", event => {
    if (event.button !== 0) return;
    lightboxDrag = { x: event.clientX, value: lightboxPercent, moved: false };
    lightbox.setPointerCapture(event.pointerId);
  });
  lightbox.addEventListener("pointermove", event => {
    if (!lightboxDrag) return;
    const delta = event.clientX - lightboxDrag.x;
    if (Math.abs(delta) < 3 && !lightboxDrag.moved) return;
    lightboxDrag.moved = true;
    adjustLightbox(lightboxDrag.value + delta, true, false);
  });
  lightbox.addEventListener("pointerup", () => {
    if (!lightboxDrag) return;
    adjustLightbox(lightboxPercent, lightboxDrag.moved ? true : !lightboxOn);
    lightboxDrag = null;
  });
  lightbox.addEventListener("pointercancel", () => {
    if (lightboxDrag?.moved) adjustLightbox(lightboxPercent, true);
    lightboxDrag = null;
  });
  lightbox.addEventListener("click", event => {
    if (event.detail === 0) adjustLightbox(lightboxPercent, !lightboxOn);
  });
  for (const direction of [-1, 1]) {
    document.querySelector('[data-action="' + (direction < 0 ? "prev-frame" : "next-frame") + '"]').addEventListener("click", event => {
      event.stopPropagation();
      if (ready) seekFrame(direction, event.shiftKey);
    });
  }
}
async function exportGIF(record, name) {
  const canvas = makeCanvas(record.width, record.height);
  const context = canvas.getContext("2d", { willReadFrequently: true });
  const { GIFEncoder, quantize, applyPalette } = window.DrawingGif;
  const gif = GIFEncoder();
  let previous;
  let palette;
  let indexes;
  let elapsed = 0;
  let encodedTime = 0;
  for (let i = 0; i < record.frames.length; i++) {
    const frame = record.frames[i];
    const image = frameAt(record.frames, i).image;
    if (i === 0 || image !== previous) {
      context.fillStyle = "#fff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      if (image) context.drawImage(await decode(image), 0, 0);
      const rgba = context.getImageData(0, 0, canvas.width, canvas.height).data;
      palette = quantize(rgba, 256);
      indexes = applyPalette(rgba, palette);
      previous = image;
    }
    elapsed += frame.hold * 1000 / record.fps;
    const delay = Math.max(10, Math.round((elapsed - encodedTime) / 10) * 10);
    gif.writeFrame(indexes, canvas.width, canvas.height, { palette, delay, repeat: 0 });
    encodedTime += delay;
    if (i % 5 === 0) await new Promise(resolve => setTimeout(resolve, 0));
  }
  gif.finish();
  await saveDownload(new Blob([gif.bytes()], { type: "image/gif" }), name);
}
function gcd(a, b) { return b ? gcd(b, a % b) : a; }
async function importGIF(file) {
  const { parseGIF, decompressFrames } = window.DrawingGif;
  const parsed = parseGIF(await file.arrayBuffer());
  const width = parsed.lsd.width;
  const height = parsed.lsd.height;
  if (!width || !height || width > maxSide || height > maxSide) throw new Error("dimensions");
  const source = decompressFrames(parsed, true);
  if (!source.length) throw new Error("frames");
  const canvas = makeCanvas(width, height);
  const context = canvas.getContext("2d", { willReadFrequently: true });
  const patch = makeCanvas(1, 1);
  const patchContext = patch.getContext("2d");
  const output = makeCanvas(width, height);
  const outputContext = output.getContext("2d");
  const gifBackground = parsed.gct?.[parsed.lsd.backgroundColorIndex];
  const backgroundColor = gifBackground ? "rgb(" + gifBackground.join(",") + ")" : null;
  if (backgroundColor && source[0].transparentIndex === undefined) {
    context.fillStyle = backgroundColor;
    context.fillRect(0, 0, width, height);
  }
  const delays = source.map(frame => Math.max(1, Math.round((frame.delay || 100) / 10)));
  const unit = Math.min(100, delays.reduce(gcd));
  const frames = [];
  let previous;
  for (let i = 0; i < source.length; i++) {
    const frame = source[i];
    const { left, top, width: w, height: h } = frame.dims;
    const restore = frame.disposalType === 3 ? context.getImageData(0, 0, width, height) : null;
    patch.width = w;
    patch.height = h;
    patchContext.putImageData(new ImageData(frame.patch, w, h), 0, 0);
    context.drawImage(patch, left, top);
    outputContext.fillStyle = "#fff";
    outputContext.fillRect(0, 0, width, height);
    outputContext.drawImage(canvas, 0, 0);
    const image = output.toDataURL("image/png");
    let hold = Math.max(1, Math.round(delays[i] / unit));
    frames.push(image === (previous || whiteImage(width, height)) ? { hold: Math.min(600, hold) } : { hold: Math.min(600, hold), image, thumb: thumbnail(output) });
    while (hold > 600) {
      hold -= 600;
      frames.push({ hold: Math.min(600, hold) });
    }
    previous = image;
    if (frame.disposalType === 2) {
      if (backgroundColor && frame.transparentIndex === undefined) {
        context.fillStyle = backgroundColor;
        context.fillRect(left, top, w, h);
      } else context.clearRect(left, top, w, h);
    }
    if (restore) context.putImageData(restore, 0, 0);
    if (i % 5 === 0) await new Promise(resolve => setTimeout(resolve, 0));
  }
  await startAnimation(drawingName(file.name.replace(/\.gif$/i, "")), width, height, frames, 100 / unit);
}
