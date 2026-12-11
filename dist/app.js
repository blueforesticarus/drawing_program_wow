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
// Each path is a 16-pixel grid traced from the original tool symbol.
const icons = {
  pencil: "M10 2h2v1h-2zM9 3h4v1h-4zM8 4h6v1h-6zM7 5h2v1h-2zM10 5h4v1h-4zM6 6h2v1h-2zM11 6h2v1h-2zM5 7h2v1h-2zM10 7h2v1h-2zM4 8h2v1h-2zM9 8h2v1h-2zM3 9h2v1h-2zM8 9h2v1h-2zM2 10h2v1h-2zM7 10h2v1h-2zM2 11h3v1h-3zM6 11h2v1h-2zM2 12h5v1h-5zM1 13h5v1h-5zM2 14h1v1h-1z",
  brush: "M12 1h2v1h-2zM11 2h4v1h-4zM10 3h2v1h-2zM13 3h2v1h-2zM9 4h2v1h-2zM12 4h2v1h-2zM8 5h2v1h-2zM12 5h2v1h-2zM7 6h2v1h-2zM11 6h2v1h-2zM6 7h2v1h-2zM10 7h2v1h-2zM6 8h2v1h-2zM9 8h2v1h-2zM3 9h4v1h-4zM8 9h2v1h-2zM2 10h7v1h-7zM2 11h2v1h-2zM6 11h2v1h-2zM2 12h1v1h-1zM6 12h2v1h-2zM1 13h7v1h-7zM1 14h5v1h-5z",
  spray: "M11 1h1v1h-1zM11 2h1v1h-1zM13 3h1v1h-1zM5 4h4v1h-4zM11 4h1v1h-1zM5 5h4v1h-4zM13 5h1v1h-1zM4 6h6v1h-6zM13 6h1v1h-1zM3 7h3v1h-3zM8 7h3v1h-3zM3 8h2v1h-2zM9 8h2v1h-2zM3 9h2v1h-2zM9 9h2v1h-2zM3 10h2v1h-2zM9 10h2v1h-2zM3 11h2v1h-2zM9 11h2v1h-2zM3 12h2v1h-2zM9 12h2v1h-2zM3 13h8v1h-8zM4 14h6v1h-6z",
  eraser: "M8 2h4v1h-4zM7 3h2v1h-2zM10 3h3v1h-3zM6 4h2v1h-2zM11 4h3v1h-3zM5 5h2v1h-2zM12 5h2v1h-2zM4 6h3v1h-3zM13 6h1v1h-1zM3 7h2v1h-2zM6 7h2v1h-2zM12 7h2v1h-2zM2 8h2v1h-2zM7 8h2v1h-2zM11 8h2v1h-2zM2 9h1v1h-1zM8 9h4v1h-4zM2 10h2v1h-2zM9 10h2v1h-2zM2 11h3v1h-3zM8 11h3v1h-3zM3 12h3v1h-3zM7 12h3v1h-3zM4 13h11v1h-11z",
  fill: "M4 2h2v1h-2zM4 3h5v1h-5zM5 4h5v1h-5zM4 5h7v1h-7zM3 6h2v1h-2zM7 6h5v1h-5zM2 7h2v1h-2zM10 7h3v1h-3zM1 8h12v1h-12zM2 9h2v1h-2zM10 9h4v1h-4zM2 10h2v1h-2zM10 10h5v1h-5zM3 11h2v1h-2zM9 11h2v1h-2zM12 11h3v1h-3zM4 12h2v1h-2zM8 12h2v1h-2zM11 12h2v1h-2zM14 12h1v1h-1zM5 13h4v1h-4zM11 13h4v1h-4zM12 14h2v1h-2z",
  picker: "M10 1h3v1h-3zM9 2h5v1h-5zM8 3h2v1h-2zM13 3h1v1h-1zM7 4h2v1h-2zM13 4h1v1h-1zM6 5h3v1h-3zM12 5h2v1h-2zM5 6h2v1h-2zM8 6h2v1h-2zM11 6h2v1h-2zM4 7h2v1h-2zM9 7h4v1h-4zM3 8h2v1h-2zM8 8h4v1h-4zM2 9h2v1h-2zM7 9h3v1h-3zM2 10h1v1h-1zM6 10h3v1h-3zM2 11h1v1h-1zM5 11h3v1h-3zM1 12h6v1h-6zM1 13h4v1h-4z",
  select: "M3 2h6v1h-6zM10 2h3v1h-3zM2 3h2v1h-2zM12 3h2v1h-2zM2 4h1v1h-1zM13 4h1v1h-1zM2 5h1v1h-1zM13 5h1v1h-1zM13 6h1v1h-1zM2 7h1v1h-1zM13 7h1v1h-1zM2 8h1v1h-1zM13 8h1v1h-1zM2 9h1v1h-1zM2 10h1v1h-1zM13 10h1v1h-1zM2 11h1v1h-1zM13 11h1v1h-1zM2 12h2v1h-2zM12 12h2v1h-2zM3 13h3v1h-3zM7 13h6v1h-6z",
  lasso: "M9 2h4v1h-4zM7 3h2v1h-2zM12 3h2v1h-2zM3 4h5v1h-5zM13 4h1v1h-1zM3 5h1v1h-1zM13 5h2v1h-2zM2 6h1v1h-1zM13 6h2v1h-2zM2 7h1v1h-1zM13 7h2v1h-2zM2 8h1v1h-1zM12 8h2v1h-2zM2 9h2v1h-2zM12 9h2v1h-2zM3 10h3v1h-3zM9 10h3v1h-3zM5 11h6v1h-6zM6 12h1v1h-1zM6 13h2v1h-2zM7 14h2v1h-2z",
  text: "M3 2h10v1h-10zM3 3h1v1h-1zM7 3h2v1h-2zM12 3h1v1h-1zM3 4h1v1h-1zM7 4h2v1h-2zM12 4h1v1h-1zM7 5h2v1h-2zM7 6h2v1h-2zM7 7h2v1h-2zM7 8h2v1h-2zM7 9h2v1h-2zM7 10h2v1h-2zM7 11h2v1h-2zM7 12h2v1h-2zM5 13h6v1h-6z",
  line: "M11 3h2v1h-2zM10 4h3v1h-3zM9 5h3v1h-3zM8 6h3v1h-3zM7 7h3v1h-3zM6 8h3v1h-3zM5 9h3v1h-3zM4 10h3v1h-3zM3 11h3v1h-3zM3 12h2v1h-2z",
  curve: "M12 4h2v1h-2zM12 5h2v1h-2zM12 6h2v1h-2zM4 7h4v1h-4zM11 7h2v1h-2zM3 8h9v1h-9zM3 9h1v1h-1zM2 10h2v1h-2zM2 11h2v1h-2zM2 12h1v1h-1z",
  rectangle: "M2 3h11v1h-11zM2 4h12v1h-12zM2 5h1v1h-1zM13 5h1v1h-1zM2 6h1v1h-1zM13 6h1v1h-1zM2 7h1v1h-1zM13 7h1v1h-1zM2 8h1v1h-1zM13 8h1v1h-1zM2 9h1v1h-1zM13 9h1v1h-1zM2 10h1v1h-1zM13 10h1v1h-1zM2 11h12v1h-12zM3 12h10v1h-10z",
  rounded: "M4 3h8v1h-8zM3 4h10v1h-10zM2 5h2v1h-2zM12 5h2v1h-2zM2 6h1v1h-1zM13 6h1v1h-1zM2 7h1v1h-1zM13 7h1v1h-1zM2 8h1v1h-1zM13 8h1v1h-1zM2 9h1v1h-1zM13 9h1v1h-1zM2 10h2v1h-2zM12 10h2v1h-2zM3 11h10v1h-10zM4 12h8v1h-8z",
  ellipse: "M6 3h4v1h-4zM4 4h8v1h-8zM3 5h2v1h-2zM11 5h2v1h-2zM2 6h2v1h-2zM12 6h2v1h-2zM2 7h2v1h-2zM12 7h2v1h-2zM2 8h2v1h-2zM12 8h2v1h-2zM2 9h2v1h-2zM12 9h2v1h-2zM3 10h2v1h-2zM11 10h2v1h-2zM4 11h8v1h-8zM6 12h4v1h-4z",
  polygon: "M4 3h4v1h-4zM4 4h6v1h-6zM4 5h1v1h-1zM8 5h3v1h-3zM3 6h2v1h-2zM10 6h2v1h-2zM3 7h2v1h-2zM10 7h2v1h-2zM3 8h1v1h-1zM11 8h2v1h-2zM2 9h2v1h-2zM12 9h1v1h-1zM2 10h2v1h-2zM12 10h2v1h-2zM3 11h3v1h-3zM10 11h3v1h-3zM5 12h6v1h-6zM7 13h2v1h-2z",
  magnifier: "M5 2h3v1h-3zM4 3h6v1h-6zM3 4h2v1h-2zM6 4h1v1h-1zM9 4h1v1h-1zM2 5h2v1h-2zM6 5h1v1h-1zM9 5h2v1h-2zM2 6h9v1h-9zM2 7h2v1h-2zM6 7h2v1h-2zM9 7h2v1h-2zM3 8h1v1h-1zM6 8h1v1h-1zM9 8h2v1h-2zM3 9h8v1h-8zM5 10h7v1h-7zM10 11h3v1h-3zM11 12h3v1h-3zM12 13h2v1h-2z",
  hand: "M7 1h3v1h-3zM6 2h5v1h-5zM5 3h3v1h-3zM9 3h3v1h-3zM5 4h1v1h-1zM7 4h1v1h-1zM9 4h1v1h-1zM11 4h2v1h-2zM5 5h1v1h-1zM7 5h1v1h-1zM9 5h1v1h-1zM11 5h3v1h-3zM5 6h1v1h-1zM7 6h1v1h-1zM9 6h1v1h-1zM11 6h1v1h-1zM13 6h1v1h-1zM3 7h3v1h-3zM7 7h1v1h-1zM9 7h1v1h-1zM11 7h1v1h-1zM13 7h1v1h-1zM2 8h4v1h-4zM11 8h1v1h-1zM13 8h1v1h-1zM2 9h2v1h-2zM13 9h1v1h-1zM3 10h1v1h-1zM12 10h2v1h-2zM3 11h2v1h-2zM12 11h2v1h-2zM4 12h2v1h-2zM12 12h1v1h-1zM5 13h8v1h-8zM7 14h4v1h-4z",
  file: "M4 1h6v1h-6zM3 2h8v1h-8zM3 3h2v1h-2zM9 3h3v1h-3zM3 4h2v1h-2zM9 4h1v1h-1zM11 4h2v1h-2zM3 5h2v1h-2zM9 5h4v1h-4zM3 6h2v1h-2zM9 6h4v1h-4zM3 7h2v1h-2zM12 7h1v1h-1zM3 8h2v1h-2zM12 8h1v1h-1zM3 9h2v1h-2zM12 9h1v1h-1zM3 10h2v1h-2zM12 10h1v1h-1zM3 11h2v1h-2zM12 11h1v1h-1zM3 12h2v1h-2zM12 12h1v1h-1zM3 13h10v1h-10zM4 14h9v1h-9z",
  theme: "M5 2h6v1h-6zM4 3h3v1h-3zM9 3h3v1h-3zM3 4h2v1h-2zM8 4h2v1h-2zM11 4h2v1h-2zM2 5h2v1h-2zM5 5h2v1h-2zM12 5h2v1h-2zM2 6h2v1h-2zM11 6h3v1h-3zM2 7h1v1h-1zM4 7h1v1h-1zM12 7h2v1h-2zM2 8h1v1h-1zM12 8h2v1h-2zM2 9h2v1h-2zM9 9h4v1h-4zM2 10h2v1h-2zM8 10h3v1h-3zM3 11h2v1h-2zM9 11h2v1h-2zM4 12h3v1h-3zM9 12h2v1h-2zM5 13h5v1h-5z",
  download: "M7 2h2v1h-2zM7 3h2v1h-2zM7 4h2v1h-2zM7 5h2v1h-2zM7 6h2v1h-2zM5 7h6v1h-6zM5 8h6v1h-6zM6 9h4v1h-4zM3 10h1v1h-1zM12 10h1v1h-1zM3 11h1v1h-1zM12 11h1v1h-1zM3 12h1v1h-1zM12 12h1v1h-1zM3 13h10v1h-10z",
  undo: "M4 3h2v1h-2zM3 4h2v1h-2zM2 5h2v1h-2zM1 6h10v1h-10zM2 7h3v1h-3zM10 7h2v1h-2zM3 8h2v1h-2zM11 8h2v1h-2zM4 9h2v1h-2zM12 9h1v1h-1zM5 10h1v1h-1zM12 10h1v1h-1zM11 11h2v1h-2zM10 12h2v1h-2zM7 13h4v1h-4z",
  redo: "M10 3h2v1h-2zM11 4h2v1h-2zM12 5h2v1h-2zM5 6h10v1h-10zM4 7h2v1h-2zM11 7h3v1h-3zM3 8h2v1h-2zM11 8h2v1h-2zM3 9h1v1h-1zM10 9h2v1h-2zM3 10h1v1h-1zM10 10h1v1h-1zM3 11h2v1h-2zM4 12h2v1h-2zM5 13h4v1h-4z",
  save: "M3 2h9v1h-9zM3 3h1v1h-1zM5 3h2v1h-2zM10 3h3v1h-3zM3 4h1v1h-1zM5 4h2v1h-2zM10 4h1v1h-1zM12 4h2v1h-2zM3 5h1v1h-1zM5 5h6v1h-6zM13 5h1v1h-1zM3 6h1v1h-1zM6 6h5v1h-5zM13 6h1v1h-1zM3 7h1v1h-1zM13 7h1v1h-1zM3 8h1v1h-1zM5 8h7v1h-7zM13 8h1v1h-1zM3 9h1v1h-1zM5 9h1v1h-1zM10 9h2v1h-2zM13 9h1v1h-1zM3 10h1v1h-1zM5 10h1v1h-1zM11 10h1v1h-1zM13 10h1v1h-1zM3 11h1v1h-1zM5 11h1v1h-1zM11 11h1v1h-1zM13 11h1v1h-1zM3 12h3v1h-3zM10 12h4v1h-4zM3 13h11v1h-11z",
  library: "M5 2h7v1h-7zM3 4h10v1h-10zM3 5h2v1h-2zM12 5h2v1h-2zM3 6h1v1h-1zM13 6h1v1h-1zM3 7h1v1h-1zM5 7h2v1h-2zM13 7h1v1h-1zM3 8h1v1h-1zM5 8h2v1h-2zM9 8h3v1h-3zM13 8h1v1h-1zM3 9h11v1h-11zM3 10h2v1h-2zM7 10h2v1h-2zM11 10h3v1h-3zM2 11h2v1h-2zM12 11h2v1h-2zM3 12h2v1h-2zM12 12h2v1h-2zM3 13h10v1h-10z",
  local: "M2 3h12v1h-12zM2 4h2v1h-2zM12 4h2v1h-2zM2 5h1v1h-1zM13 5h1v1h-1zM2 6h1v1h-1zM13 6h1v1h-1zM2 7h1v1h-1zM13 7h1v1h-1zM2 8h1v1h-1zM13 8h1v1h-1zM2 9h1v1h-1zM13 9h1v1h-1zM2 10h2v1h-2zM7 10h2v1h-2zM12 10h2v1h-2zM3 11h10v1h-10zM7 12h2v1h-2zM6 13h4v1h-4zM6 14h4v1h-4z",
  plus: "M7 3h2v1h-2zM7 4h2v1h-2zM7 5h2v1h-2zM7 6h2v1h-2zM3 7h10v1h-10zM3 8h10v1h-10zM7 9h2v1h-2zM7 10h2v1h-2zM7 11h2v1h-2zM7 12h2v1h-2z",
  close: "M3 4h3v1h-3zM10 4h2v1h-2zM4 5h3v1h-3zM9 5h3v1h-3zM5 6h6v1h-6zM6 7h4v1h-4zM6 8h4v1h-4zM5 9h6v1h-6zM4 10h3v1h-3zM9 10h3v1h-3zM3 11h3v1h-3zM10 11h2v1h-2z",
  swap: "M9 2h2v1h-2zM10 3h2v1h-2zM10 4h3v1h-3zM2 5h11v1h-11zM10 6h3v1h-3zM9 7h3v1h-3zM4 8h2v1h-2zM3 9h3v1h-3zM3 10h11v1h-11zM3 11h3v1h-3zM4 12h2v1h-2zM5 13h2v1h-2z",
  keyboard: "M2 3h12v1h-12zM1 4h14v1h-14zM1 5h2v1h-2zM13 5h2v1h-2zM1 6h2v1h-2zM4 6h1v1h-1zM6 6h1v1h-1zM8 6h4v1h-4zM13 6h2v1h-2zM1 7h2v1h-2zM13 7h2v1h-2zM1 8h2v1h-2zM13 8h2v1h-2zM1 9h2v1h-2zM4 9h1v1h-1zM6 9h6v1h-6zM13 9h2v1h-2zM1 10h2v1h-2zM13 10h2v1h-2zM1 11h14v1h-14zM2 12h12v1h-12z",
  fit: "M2 2h5v1h-5zM9 2h5v1h-5zM2 3h2v1h-2zM12 3h2v1h-2zM2 4h1v1h-1zM13 4h1v1h-1zM2 5h1v1h-1zM5 5h6v1h-6zM13 5h1v1h-1zM2 6h1v1h-1zM5 6h1v1h-1zM10 6h1v1h-1zM13 6h1v1h-1zM5 7h1v1h-1zM10 7h1v1h-1zM5 8h1v1h-1zM10 8h1v1h-1zM2 9h1v1h-1zM5 9h1v1h-1zM10 9h1v1h-1zM13 9h1v1h-1zM2 10h1v1h-1zM5 10h6v1h-6zM13 10h1v1h-1zM2 11h1v1h-1zM13 11h1v1h-1zM2 12h2v1h-2zM12 12h2v1h-2zM2 13h5v1h-5zM9 13h5v1h-5z",
  play: "M5 3h2v1h-2zM5 4h4v1h-4zM5 5h1v1h-1zM7 5h3v1h-3zM5 6h1v1h-1zM9 6h3v1h-3zM5 7h1v1h-1zM10 7h3v1h-3zM5 8h1v1h-1zM10 8h3v1h-3zM5 9h1v1h-1zM9 9h3v1h-3zM5 10h1v1h-1zM7 10h3v1h-3zM5 11h4v1h-4zM5 12h2v1h-2z",
  pause: "M5 2h1v1h-1zM10 2h1v1h-1zM4 3h2v1h-2zM10 3h2v1h-2zM4 4h2v1h-2zM10 4h2v1h-2zM4 5h2v1h-2zM10 5h2v1h-2zM4 6h2v1h-2zM10 6h2v1h-2zM4 7h2v1h-2zM10 7h2v1h-2zM4 8h2v1h-2zM10 8h2v1h-2zM4 9h2v1h-2zM10 9h2v1h-2zM4 10h2v1h-2zM10 10h2v1h-2zM4 11h2v1h-2zM10 11h2v1h-2zM4 12h2v1h-2zM10 12h2v1h-2zM5 13h1v1h-1zM10 13h1v1h-1z",
  prev: "M3 3h1v1h-1zM11 3h1v1h-1zM3 4h1v1h-1zM10 4h3v1h-3zM3 5h1v1h-1zM8 5h5v1h-5zM3 6h1v1h-1zM6 6h3v1h-3zM11 6h2v1h-2zM3 7h1v1h-1zM5 7h3v1h-3zM11 7h2v1h-2zM3 8h1v1h-1zM5 8h3v1h-3zM11 8h2v1h-2zM3 9h1v1h-1zM6 9h3v1h-3zM11 9h2v1h-2zM3 10h1v1h-1zM8 10h5v1h-5zM3 11h1v1h-1zM10 11h3v1h-3zM3 12h1v1h-1zM11 12h1v1h-1z",
  next: "M4 3h1v1h-1zM12 3h1v1h-1zM3 4h3v1h-3zM12 4h1v1h-1zM3 5h5v1h-5zM12 5h1v1h-1zM3 6h2v1h-2zM7 6h3v1h-3zM12 6h1v1h-1zM3 7h2v1h-2zM8 7h3v1h-3zM12 7h1v1h-1zM3 8h2v1h-2zM8 8h3v1h-3zM12 8h1v1h-1zM3 9h2v1h-2zM7 9h3v1h-3zM12 9h1v1h-1zM3 10h5v1h-5zM12 10h1v1h-1zM3 11h3v1h-3zM12 11h1v1h-1zM4 12h1v1h-1zM12 12h1v1h-1z",
  lightbox: "M2 1h8v1h-8zM1 2h10v1h-10zM1 3h2v1h-2zM9 3h2v1h-2zM1 4h2v1h-2zM9 4h2v1h-2zM1 5h2v1h-2zM5 5h10v1h-10zM1 6h2v1h-2zM5 6h1v1h-1zM9 6h2v1h-2zM13 6h2v1h-2zM1 7h2v1h-2zM5 7h1v1h-1zM9 7h2v1h-2zM13 7h2v1h-2zM1 8h2v1h-2zM5 8h1v1h-1zM9 8h2v1h-2zM13 8h2v1h-2zM1 9h10v1h-10zM13 9h2v1h-2zM2 10h9v1h-9zM13 10h2v1h-2zM5 11h1v1h-1zM7 11h8v1h-8zM5 12h1v1h-1zM13 12h2v1h-2zM5 13h10v1h-10zM5 14h9v1h-9z",
  "frame-grid": "M2 2h5v1h-5zM9 2h5v1h-5zM2 3h2v1h-2zM6 3h1v1h-1zM9 3h1v1h-1zM12 3h2v1h-2zM2 4h1v1h-1zM6 4h1v1h-1zM9 4h1v1h-1zM13 4h1v1h-1zM2 5h1v1h-1zM6 5h1v1h-1zM9 5h1v1h-1zM13 5h1v1h-1zM2 6h5v1h-5zM9 6h5v1h-5zM2 9h5v1h-5zM9 9h5v1h-5zM2 10h1v1h-1zM6 10h1v1h-1zM9 10h1v1h-1zM13 10h1v1h-1zM2 11h1v1h-1zM6 11h1v1h-1zM9 11h1v1h-1zM13 11h1v1h-1zM2 12h2v1h-2zM6 12h1v1h-1zM9 12h1v1h-1zM12 12h2v1h-2zM2 13h5v1h-5zM9 13h5v1h-5z",
  move: "M6 2h4v1h-4zM5 3h5v1h-5zM7 4h2v1h-2zM7 5h2v1h-2zM2 6h2v1h-2zM7 6h2v1h-2zM11 6h3v1h-3zM1 7h14v1h-14zM1 8h14v1h-14zM2 9h2v1h-2zM7 9h2v1h-2zM11 9h3v1h-3zM7 10h2v1h-2zM7 11h2v1h-2zM5 12h5v1h-5zM6 13h4v1h-4z",
  rotate: "M5 2h6v1h-6zM2 3h5v1h-5zM9 3h3v1h-3zM2 4h3v1h-3zM11 4h2v1h-2zM2 5h2v1h-2zM12 5h1v1h-1zM2 6h2v1h-2zM12 6h2v1h-2zM2 7h5v1h-5zM12 7h2v1h-2zM12 8h2v1h-2zM12 9h2v1h-2zM12 10h1v1h-1zM11 11h2v1h-2zM9 12h3v1h-3zM7 13h4v1h-4z",
  resize: "M7 3h6v1h-6zM10 4h3v1h-3zM9 5h4v1h-4zM8 6h3v1h-3zM12 6h1v1h-1zM3 7h1v1h-1zM7 7h3v1h-3zM12 7h1v1h-1zM3 8h1v1h-1zM6 8h3v1h-3zM12 8h1v1h-1zM3 9h1v1h-1zM5 9h3v1h-3zM3 10h4v1h-4zM3 11h3v1h-3zM3 12h6v1h-6z",
  check: "M13 3h1v1h-1zM12 4h2v1h-2zM11 5h2v1h-2zM10 6h2v1h-2zM2 7h1v1h-1zM9 7h2v1h-2zM2 8h2v1h-2zM8 8h2v1h-2zM3 9h2v1h-2zM7 9h2v1h-2zM4 10h4v1h-4zM5 11h2v1h-2z",
  more: "M3 7h1v1h-1zM7 7h2v1h-2zM12 7h2v1h-2zM3 8h1v1h-1zM7 8h2v1h-2zM12 8h2v1h-2z",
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
  return icons[name] ? '<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true"><path d="' + icons[name] + '"/></svg>' : "";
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
  document.querySelector('[data-action="undo"]').disabled = !history.length && !floating && !curve && !polygon && !textEdit;
  document.querySelector('[data-action="redo"]').disabled = !future.length;
}
function capture() {
  return ctx.getImageData(0, 0, art.width, art.height);
}
function snapshot(pixels = capture()) {
  return { pixels, frames: current.frames, index: current.activeFrame };
}
function checkpoint(before = capture()) {
  history.push(snapshot(before));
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
  updateHistoryButtons();
  persist({ metadataOnly: true });
  redrawPreview();
}
function undo() {
  pauseFrames(false);
  if (floating || curve || polygon || textEdit) {
    cancelTransient(false);
    return;
  }
  if (!history.length) return;
  const last = history.pop();
  historySize -= last.pixels.data.byteLength;
  future.push(snapshot());
  applyHistory(last);
}
function redo() {
  pauseFrames(false);
  if (!future.length) return;
  const before = capture();
  history.push(snapshot(before));
  historySize += before.data.byteLength;
  applyHistory(future.pop());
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
function persist({ metadataOnly = false } = {}) {
  if (!current) return;
  current = {
    ...current, width: art.width, height: art.height, updated: revision(),
  };
  if (!metadataOnly) current.frames = captureFrame(current);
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
  persist({ metadataOnly: true });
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
  zoom = Math.max(.05, Math.min(1, (viewport.clientWidth - pad) / art.width, (viewport.clientHeight - pad) / art.height));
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
  else {
    foreground = color;
    if (tool === "text") {
      $("#text-color").value = color;
      updateTextStyle("color", color);
    }
  }
  updateColors();
}
function rgba(color) {
  return [parseInt(color.slice(1, 3), 16), parseInt(color.slice(3, 5), 16), parseInt(color.slice(5, 7), 16), 255];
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
  if (playing) { placeSelectionClose(); return; }
  drawSelectionPreview();
  drawText(preview, textEdit);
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
    commitFloating();
    if (flood(start, color)) persist();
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
  if (["select", "lasso"].includes(tool)) clearSelection();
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
    persist();
  } else if (kind === "curve-bend") {
    curve.controls.push(curve.preview || item.start);
    curve.preview = null;
    if (curve.controls.length === 2) commitCurve();
  } else if (kind === "curve") {
    curve = { ...item, controls: [] };
  } else if (shapes.has(kind)) {
    checkpoint();
    masked(ctx, () => drawShape(ctx, item, end));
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
    beginText(bounds(start, end), item.color);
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
  $("#text-settings").hidden = name !== "text";
  if (name === "text") $("#text-color").value = textStyle.color || foreground;
  updateToolbarLayout();
  redrawPreview();
  const hints = { polygon: "Click points. Click the first point or press Enter to finish.", curve: "Drag a line, then drag two control points.", fill: "Click a region to fill it.", picker: "Click to sample a color.", select: "Drag to make a mask. Click here on the canvas or press Esc to clear it.", lasso: "Trace a free-form mask. Press Esc to clear it.", magnifier: "Left-click to zoom in, right-click to zoom out.", hand: "Drag to move around the canvas.", text: "Click or drag to type. Ctrl+Enter applies text." };
  $("#tool-hint").textContent = hints[name] || label + " · Right-click uses the secondary color";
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
    persist({ metadataOnly: true });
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
  $("#theme-export").onclick = () => void saveDownload(new Blob([JSON.stringify(collect(), null, 2)], { type: "application/json" }), "dp-wow-theme.json");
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
  showModal("Download drawing program wow", `
    <p>Use dp-wow offline in a native desktop window. Drawings stay in the app on that device.</p>
    <div class="download-list">
      <a class="download-link" href="downloads/dp-wow-macos.zip" download><span data-icon="download"></span><strong>macOS</strong><small>Apple silicon &amp; Intel · ZIP</small></a>
      <a class="download-link" href="downloads/dp-wow-windows-x64.zip" download><span data-icon="download"></span><strong>Windows</strong><small>x64 · ZIP</small></a>
      <a class="download-link" href="downloads/dp-wow-linux-amd64.deb" download><span data-icon="download"></span><strong>Linux</strong><small>Debian / Ubuntu x64 · DEB</small></a>
    </div>
    <p class="note">Desktop builds are unsigned. Windows uses Microsoft Edge WebView2. Linux uses WebKitGTK 4.1.</p>`);
}
function showHelp() {
  showModal("Keyboard shortcuts", '<dl class="shortcuts">' + [
    ["New drawing","Ctrl / ⌘ + N"],["Open image","Ctrl / ⌘ + O"],["Export image","Ctrl / ⌘ + S"],
    ["Undo / Redo","Ctrl / ⌘ + Z / Shift + Z"],["Cut / Copy / Paste","Ctrl / ⌘ + X / C / V"],
    ["Select all","Ctrl / ⌘ + A"],["Clear pixels inside selection","Delete"],["Apply paste or shape","Enter"],
    ["Apply text","Ctrl / ⌘ + Enter"],["Clear the mask or cancel","Esc"],["Constrain a line or shape","Shift + drag"],
    ["Next / previous frame","Space / Shift + Space"],["Jump to a keyframe","Shift + click seek"],
    ["Swap colors","X"],["Zoom","+/−"], ...tools.map(([, label, key]) => [label, key]),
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
  clear: () => { pauseFrames(false); commitTransient(); checkpoint(); masked(ctx, () => paintBackground()); persist(); },
  "clear-selection": clearSelection,
  "apply-text": () => { commitText(); art.focus({ preventScroll: true }); },
  "cancel-text": cancelText,
  "play-frames": playFrames,
  "frame-grid": toggleFrameGrid,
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
  file: () => [item("New drawing", "new", "Ctrl+N"), item("Open JPG or GIF…", "open", "Ctrl+O"), item("Duplicate drawing", "duplicate"), item("Rename drawing…", "rename"), [], item("Export image…", "export", "Ctrl+S")],
  edit: () => [item("Undo", "undo", "Ctrl+Z", !history.length && !floating && !curve && !polygon && !textEdit), item("Redo", "redo", "Ctrl+Shift+Z", !future.length), [], item("Cut", "cut", "Ctrl+X"), item("Copy", "copy", "Ctrl+C"), item("Paste", "paste", "Ctrl+V"), item("Select all", "all", "Ctrl+A"), item("Delete selection", "delete", "Delete", !selection), item("Clear drawing", "clear")],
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
  if (button.dataset.tool && ready && !busy) { pauseFrames(false); setTool(button.dataset.tool); }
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
  if (key === "escape") {
    dismissMenu();
    if (textEdit) cancelText();
    else if (frameGridOpen) toggleFrameGrid(false);
    else if (playing) pauseFrames();
    else if (sizeDrag) endResizeGuide();
    else cancelTransient();
    return;
  }
  if (key === " ") {
    event.preventDefault();
    seekFrame(event.shiftKey ? -1 : 1);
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
  if (matched) { pauseFrames(false); setTool(matched[0]); }
});
if (window.ResizeObserver) {
  const observer = new ResizeObserver(() => { updateToolbarLayout(); if (autoFit) fitCanvas(); else { renderRulers(); placeSelectionClose(); } });
  observer.observe(viewport);
  observer.observe($(".workbench"));
} else {
  window.addEventListener("resize", () => { updateToolbarLayout(); if (autoFit) fitCanvas(); else renderRulers(); });
}
window.addEventListener("pagehide", () => { pauseFrames(); commitTransient(); });
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") { pauseFrames(); commitTransient(); }
});
async function initialize() {
  applyTheme(theme);
  if (window.pixelDeskDesktop) document.querySelector('[data-action="downloads"]').hidden = true;
  updateColors();
  setTool(tool);
  initTimeline();
  initResizeHandles();
  initTextControls();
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
