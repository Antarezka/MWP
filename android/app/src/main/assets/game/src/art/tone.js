// ACES filmic tone mapping (owner 30 Dec 2026), the last step over the whole game world (the HUD above it is left alone).
// Narkowicz's fit of the ACES curve, per channel, handed to the compositor as a colour table (SVG feComponentTransfer), so no pixel is touched in JS.
// The art is painted for a plain screen (not HDR), so the curve is scaled to keep white white: it adds contrast and a soft shoulder without dimming the picture.
export const EXPOSURE = 0.65;
const toLin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), toSrgb = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
const aces = (x) => (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14);
export const STRENGTH = 0.7;   // 1 = the pure curve (dark tones at 10 % would fall to 4 %: night turns black); 0 = off
export function acesTable(n = 33) { const white = aces(EXPOSURE); return Array.from({ length: n }, (_, i) => { const v = i / (n - 1); return v + (toSrgb(Math.min(1, aces(toLin(v) * EXPOSURE) / white)) - v) * STRENGTH; }); }

export function applyAces(canvas, on) {
  if (typeof document === "undefined" || !canvas.style) return;
  if (!on) { canvas.style.filter = ""; return; }
  if (!document.getElementById("mwp-aces")) {
    const NS = "http://www.w3.org/2000/svg", make = (tag, attrs) => { const el = document.createElementNS(NS, tag); for (const k in attrs) el.setAttribute(k, attrs[k]); return el; };
    const svg = make("svg", { width: 0, height: 0, "aria-hidden": "true", style: "position:absolute" }), filter = make("filter", { id: "mwp-aces", x: "0", y: "0", width: "100%", height: "100%", "color-interpolation-filters": "sRGB" }), transfer = make("feComponentTransfer", {});
    const table = acesTable().map((v) => v.toFixed(4)).join(" ");
    for (const ch of ["R", "G", "B"]) transfer.appendChild(make("feFunc" + ch, { type: "table", tableValues: table }));
    filter.appendChild(transfer); svg.appendChild(filter); document.body.appendChild(svg);
  }
  canvas.style.filter = "url(#mwp-aces)";
}
