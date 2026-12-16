// Water style preset.  Source: the owner's "2D Pixel River Water Studio" (three.js river shader, depth-style studio), preset 23 "Sumi-e Ink Wash Scroll".
// To restyle the river, paste another preset's values over this object (same key names as the studio's exported JSON); water3d.js reads them at start-up.
// Keys the game does not use yet are kept so a preset can be dropped in without editing.
export const WATER_PRESET = {
  name: "Sumi-e Ink Wash Scroll",
  resolution: { width: 200, height: 300 },
  palette: { shallow: "#cbd5e1", mid: "#64748b", deep: "#1e293b", foam: "#ffffff" },
  toonBands: 7, ditherStrength: 1,
  depthScale: 1.35, clarity: 0.61, underwaterVisibility: 0.68, fishVisibility: 0.68,
  reflectionStrength: 0.66, reflectionDistortion: 0.34,
  rippleDistortion: 0.34, rippleFrequency: 1.05, rippleAmplitude: 0.56, rippleSpeed: 1, contactRippleIntensity: 0.64, rippleDissipation: 1.35,
  flowSpeed: 1, flowDirection: { x: 0.92, y: -0.39 }, streakIntensity: 0.76, streakFrequency: 1.15, turbulenceIntensity: 0.52,
  foamIntensity: 1, foamDensity: 0.76, shorelineFoamWidth: 0.085, obstacleFoamIntensity: 0.82, foamSpeed: 1, foamDissipation: 0.62,
  wakeLength: 0.44, wakeOpacity: 0.66, wakeDissipation: 0.54, eddyIntensity: 0.54, eddyFrequency: 1.05,
  causticsIntensity: 0.26, causticsSpeed: 0.92, causticsScale: 1, specularIntensity: 0.48, glintDensity: 0.4,
  particleDensity: 0.46, particleSpeed: 0.85, floatingLeafDensity: 0.75,
};
