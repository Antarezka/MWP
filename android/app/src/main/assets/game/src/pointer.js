// Two-touch pointer for the menu sheets (owner D-061 / D-089: "ketuk-1 pindah pointer, ketuk-2 konfirmasi" in ALL menus; never for HUD gameplay buttons).
// The first touch on a choice only MOVES the pointer to it (red ring + a small arrow); touching the choice the pointer is on confirms it, so a stray touch never commits anything.
// What counts as a choice (PICK): list rows and action buttons. Navigation chrome and settings controls (tabs, close, quantity/segment chips, toggles, sliders, skill-tree nodes) stay single-touch.
// The pointer survives a sheet redraw (the sheet re-renders on every economy change): it is re-applied to the same row by position + label.
export const PICK = ".gp-item,.gp-mob,.sb-row:not(.cl-row),.sb-slot,.au-it,.gm-btn";
export const SKIP = ".gm-chip,.gp-x,.gs-toggle,.gs-seg button,.bk-node,.cl-row,input,select,textarea";

export function twoTap(root, { pick = PICK, skip = SKIP, hold = 8000, onPoint } = {}) {
  let cur = null, idx = -1, sig = "", timer = 0;
  const label = (el) => (el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 60);
  const all = () => [...root.querySelectorAll(pick)].filter((el) => !el.matches(skip));
  const clear = () => { cur?.classList.remove("ptd"); cur = null; idx = -1; sig = ""; clearTimeout(timer); };
  const point = (el) => { clear(); cur = el; idx = all().indexOf(el); sig = label(el); el.classList.add("ptd"); onPoint?.(el); timer = setTimeout(clear, hold); };
  root.addEventListener("click", (e) => {
    const el = e.target.closest?.(pick);
    // keyboard / programmatic clicks (detail 0) are already deliberate: confirm at once and drop the pointer
    if (!el || !root.contains(el) || el.matches(skip) || el.disabled || e.detail === 0) { if (!el || e.detail === 0) clear(); return; }
    if (el === cur) { clear(); return; }   // 2nd touch on the pointed choice: let the click through
    e.stopPropagation(); e.preventDefault(); point(el);
  }, true);
  return {
    clear,
    /** call after the sheet re-rendered: keep the pointer on the same row if it is still there */
    restore() { if (idx < 0) return; const c = all()[idx]; if (c && label(c) === sig) { cur = c; c.classList.add("ptd"); } else clear(); },
  };
}
