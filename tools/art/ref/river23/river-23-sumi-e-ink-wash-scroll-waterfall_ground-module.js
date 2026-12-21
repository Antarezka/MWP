/**
 * Auto-Generated Three.js 2D Pixel River Water Shader Module
 * Preset  : 23. Sumi-e Ink Wash Scroll
 * Variant : waterfall_ground
 * Size    : 200x300 (NearestFilter)
 *
 * Usage (ES Module):
 *   import {
 *     RIVER_CONFIG,
 *     createDepthFlowDataTexture,
 *     createAboveWaterCanvasTexture,
 *     createRiverWaterUniforms,
 *     riverWaterVertexShader,
 *     riverWaterFragmentShader
 *   } from "./river-23-sumi-e-ink-wash-scroll-waterfall_ground-module.js";
 *
 * Note: If using global CDN THREE (window.THREE), remove the import line below.
 *
 * ---------------- E. NATURAL-LANGUAGE CLAUDE PROMPT ----------------
 * Create or configure a top-down 2D pixel-art river water shader in Three.js (WebGL) matching the "23. Sumi-e Ink Wash Scroll" preset (Scene Variant: waterfall_ground):
 * - Pixel-Art Resolution & Dithering: Logical resolution 200×300px with THREE.NearestFilter upscaling, pixel-grid UV snapping, 4×4 ordered Bayer dithering (strength 1), and 7 stepped tonal bands.
 * - Color Palette & Depth Absorption: Transition from shallow translucent (#cbd5e1) through mid-depth (#64748b) to deep ink-slate (#1e293b) with depth absorption scale 1.35, water clarity 0.61, and underwater/fish visibility 0.68.
 * - Above-Water Reflections & Ripples: Vertically mirror only above-water terrain, trees, characters, and protruding stones (reflection strength 0.6, unified reflection & ripple distortion 0.34) with interactive circular ripples (amplitude 0.56, dissipation 1.35) and stone contact ripples (0.64).
 * - Flow Map, Streaks, Wakes & Kármán Eddies: Directional flow vector (0.92, -0.39) at speed 1.85 with elongated flow streaks (intensity 0.52, turbulence 0.52), downstream Kármán vortex eddies (intensity 0.54), and obstacle wake trails (length 0.96, opacity 0.66, dissipation 0.54).
 * - Foam, Caustics, Glints & Floating Props: Crisp #ffffff shoreline and obstacle foam (intensity 0.58, density 0.76, dissipation 0.62), double silk shoreline wave ribbons (0), concentric stone contact rings (0), cellular underwater caustics (intensity 0.9, luminous F2-F1 web 0, speed 0.92), specular surface glints (0.48), 4-point starlight sparkles (0), suspended underwater particles (0.46), and floating leaves/petals (0.75).
 * - Qi & Curse Aura Effects: Inner-water breathing Qi light glow (intensity 0, color #b8fff9, breath speed 1), Curse black-light aura pulse (intensity 0, rim color #94a3b8), and billowing thick dark smoke wisps (intensity 0).
 * - Waterfall & Sky Cloud-Mist Variant (waterfall_ground): Fall speed 1, billowing mist/cloud bank density 0.86 & spread 0.79, splash/spray droplets 0.72, sky gradient #d6d0c0 → #f3efe4.
 */
import * as THREE from "three";

// ================= A. COMPLETE PRESET CONFIGURATION =================
export const RIVER_CONFIG = {
  "id": "23",
  "styleName": "23. Sumi-e Ink Wash Scroll",
  "category": "Stylized",
  "sceneVariant": "waterfall_ground",
  "description": "Monochromatic East-Asian ink wash river with crisp cel-stepped grey tones, subtle ink-grain dithering, and stark white foam crests.",
  "resolution": {
    "width": 200,
    "height": 300,
    "label": "200x300"
  },
  "palette": {
    "shallow": "#cbd5e1",
    "mid": "#64748b",
    "deep": "#1e293b",
    "foam": "#ffffff"
  },
  "pixelArtAndDithering": {
    "toonBands": 7,
    "ditherStrength": 1,
    "filterMode": "NearestFilter"
  },
  "depthAndClarity": {
    "depthScale": 1.35,
    "waterClarity": 0.61,
    "underwaterVisibility": 0.68,
    "fishVisibility": 0.68
  },
  "reflectionsAndRipples": {
    "reflectionStrength": 0.6,
    "reflectionDistortion": 0.34,
    "rippleDistortion": 0.34,
    "rippleFrequency": 1.05,
    "rippleAmplitude": 0.56,
    "rippleSpeed": 1,
    "contactRippleIntensity": 0.64,
    "rippleDissipation": 1.35
  },
  "flowAndTurbulence": {
    "flowSpeed": 1.85,
    "flowDirection": {
      "x": 0.92,
      "y": -0.39
    },
    "streakIntensity": 0.52,
    "streakFrequency": 1.15,
    "turbulenceIntensity": 0.52
  },
  "wakesEddiesAndFoam": {
    "foamIntensity": 0.58,
    "foamDensity": 0.76,
    "shorelineFoamWidth": 0.085,
    "obstacleFoamIntensity": 0.82,
    "foamSpeed": 1,
    "foamDissipation": 0.62,
    "wakeLength": 0.96,
    "wakeOpacity": 0.66,
    "wakeDissipation": 0.54,
    "eddyIntensity": 0.54,
    "eddyFrequency": 1.05
  },
  "causticsGlintsAndParticles": {
    "causticsIntensity": 0.9,
    "causticsSpeed": 0.92,
    "causticsScale": 1,
    "causticWebMode": 0,
    "specularIntensity": 0.48,
    "glintDensity": 0.4,
    "starGlintIntensity": 0,
    "particleDensity": 0.46,
    "particleSpeed": 0.85
  },
  "shorelineRibbonsAndRings": {
    "shoreRibbonIntensity": 0,
    "contactRingLines": 0
  },
  "qiAndCurseEffects": {
    "qiGlowIntensity": 0,
    "qiBreathSpeed": 1,
    "qiGlowColor": "#b8fff9",
    "curseGlowIntensity": 0,
    "curseSmokeIntensity": 0,
    "curseRimColor": "#94a3b8"
  },
  "waterfallAndMist": {
    "sceneMode": 2,
    "waterfallSpeed": 1,
    "mistCloudDensity": 0.86,
    "mistCloudSpread": 0.79,
    "sprayIntensity": 0.72,
    "skyPalette": {
      "top": "#d6d0c0",
      "bot": "#f3efe4",
      "cloud": "#f8fafc",
      "star": 0,
      "parchment": 1
    }
  },
  "floatingEnvironment": {
    "floatingLeafDensity": 0.75,
    "floatingLeafBobAmplitude": 0.0045,
    "floatingLeafDriftSpeed": 0.026,
    "leafContactRipple": 0.45
  },
  "layersEnabled": {
    "underwaterRiverbedAndFish": true,
    "aboveWaterReflections": true,
    "underwaterCaustics": true,
    "foamAndWakes": true,
    "floatingLeavesAndFlowers": true
  }
};

export const MAX_RIPPLES = 16;

// ================= B. READY-TO-USE THREE.JS UNIFORMS FACTORY =================
export function createRiverWaterUniforms({
  depthFlowDataTexture = null,
  aboveWaterCanvasTexture = null,
} = {}) {
  const rippleBuffer = Array.from(
    { length: MAX_RIPPLES },
    () => new THREE.Vector4(-10, -10, -100, 0)
  );

  return {
    uTime: { value: 0.0 },
    uResolution: { value: new THREE.Vector2(200, 300) },
    uDepthFlowMap: { value: depthFlowDataTexture },
    uAboveWaterMap: { value: aboveWaterCanvasTexture },

    uShallowColor: { value: new THREE.Color("#cbd5e1") },
    uMidColor: { value: new THREE.Color("#64748b") },
    uDeepColor: { value: new THREE.Color("#1e293b") },
    uFoamColor: { value: new THREE.Color("#ffffff") },

    uDepthScale: { value: 1.35 },
    uClarity: { value: 0.61 },
    uUnderwaterVisibility: { value: 0.68 },
    uToonBands: { value: 7 },
    uDitherStrength: { value: 1 },

    uFlowSpeed: { value: 1.85 },
    uFlowDirection: { value: new THREE.Vector2(0.92, -0.39) },
    uStreakIntensity: { value: 0.52 },
    uStreakFrequency: { value: 1.15 },
    uTurbulenceIntensity: { value: 0.52 },

    uReflStrength: { value: 0.6 },
    uReflDistort: { value: 0.34 },
    uRippleDistortion: { value: 0.34 },
    uRippleFrequency: { value: 1.05 },
    uRippleAmplitude: { value: 0.56 },
    uRippleSpeed: { value: 1 },
    uContactRippleIntensity: { value: 0.64 },
    uRippleDissipation: { value: 1.35 },

    uFoamIntensity: { value: 0.58 },
    uFoamDensity: { value: 0.76 },
    uShorelineFoamWidth: { value: 0.085 },
    uObstacleFoamIntensity: { value: 0.82 },
    uFoamSpeed: { value: 1 },
    uFoamDissipation: { value: 0.62 },

    uWakeLength: { value: 0.96 },
    uWakeOpacity: { value: 0.66 },
    uWakeDissipation: { value: 0.54 },
    uEddyIntensity: { value: 0.54 },
    uEddyFrequency: { value: 1.05 },

    uCausticsIntensity: { value: 0.9 },
    uCausticsSpeed: { value: 0.92 },
    uCausticsScale: { value: 1 },
    uSpecularIntensity: { value: 0.48 },
    uGlintDensity: { value: 0.4 },
    uParticleDensity: { value: 0.46 },
    uParticleSpeed: { value: 0.85 },
    uShoreRibbonIntensity: { value: 0 },
    uStarGlintIntensity: { value: 0 },
    uCausticWebMode: { value: 0 },
    uContactRingLines: { value: 0 },
    uQiGlowIntensity: { value: 0 },
    uQiBreathSpeed: { value: 1 },
    uQiGlowColor: { value: new THREE.Color("#b8fff9") },
    uCurseGlowIntensity: { value: 0 },
    uCurseSmokeIntensity: { value: 0 },
    uCurseRimColor: { value: new THREE.Color("#94a3b8") },
    uSceneMode: { value: 2 },
    uWaterfallSpeed: { value: 1 },
    uMistCloudDensity: { value: 0.86 },
    uMistCloudSpread: { value: 0.79 },
    uSprayIntensity: { value: 0.72 },
    uSkyTopColor: { value: new THREE.Color("#d6d0c0") },
    uSkyBotColor: { value: new THREE.Color("#f3efe4") },

    uShowReflections: { value: 1.0 },
    uShowCaustics: { value: 1.0 },
    uShowFoam: { value: 1.0 },
    uDebugMode: { value: 0 },
    uRipples: { value: rippleBuffer },
  };
}

// ================= C. COMPLETE GLSL SHADERS =================
export const riverWaterVertexShader = `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `;

export const riverWaterFragmentShader = `
      precision highp float;
      varying vec2 vUv;

      uniform float uTime;
      uniform vec2 uResolution;
      uniform sampler2D uDepthFlowMap;
      uniform sampler2D uAboveWaterMap;

      uniform vec3 uShallowColor;
      uniform vec3 uMidColor;
      uniform vec3 uDeepColor;
      uniform vec3 uFoamColor;

      uniform float uDepthScale;
      uniform float uClarity;
      uniform float uUnderwaterVisibility;
      uniform float uToonBands;
      uniform float uDitherStrength;

      uniform float uFlowSpeed;
      uniform vec2 uFlowDirection;
      uniform float uStreakIntensity;
      uniform float uStreakFrequency;
      uniform float uTurbulenceIntensity;

      uniform float uReflStrength;
      uniform float uReflDistort;
      uniform float uRippleDistortion;
      uniform float uRippleFrequency;
      uniform float uRippleAmplitude;
      uniform float uRippleSpeed;
      uniform float uContactRippleIntensity;
      uniform float uRippleDissipation;

      uniform float uFoamIntensity;
      uniform float uFoamDensity;
      uniform float uShorelineFoamWidth;
      uniform float uObstacleFoamIntensity;
      uniform float uFoamSpeed;
      uniform float uFoamDissipation;

      uniform float uWakeLength;
      uniform float uWakeOpacity;
      uniform float uWakeDissipation;
      uniform float uEddyIntensity;
      uniform float uEddyFrequency;

      uniform float uCausticsIntensity;
      uniform float uCausticsSpeed;
      uniform float uCausticsScale;
      uniform float uSpecularIntensity;
      uniform float uGlintDensity;
      uniform float uParticleDensity;
      uniform float uParticleSpeed;
      uniform float uShoreRibbonIntensity;
      uniform float uStarGlintIntensity;
      uniform float uCausticWebMode;
      uniform float uContactRingLines;
      uniform float uQiGlowIntensity;
      uniform float uQiBreathSpeed;
      uniform vec3 uQiGlowColor;
      uniform float uCurseGlowIntensity;
      uniform float uCurseSmokeIntensity;
      uniform vec3 uCurseRimColor;
      uniform int uSceneMode;
      uniform float uWaterfallSpeed;
      uniform float uMistCloudDensity;
      uniform float uMistCloudSpread;
      uniform float uSprayIntensity;
      uniform vec3 uSkyTopColor;
      uniform vec3 uSkyBotColor;

      uniform float uShowReflections;
      uniform float uShowCaustics;
      uniform float uShowFoam;
      uniform int uDebugMode;
      uniform vec4 uRipples[16];

      // Deterministic pixel hash & 2D value noise
      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float noise2D(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      // 4x4 Ordered Bayer Matrix for crisp pixel-art dithering
      float bayer4x4(vec2 px) {
        vec2 p = mod(floor(px), 4.0);
        int x = int(p.x);
        int y = int(p.y);
        int idx = y * 4 + x;
        if (idx == 0) return 0.0 / 16.0;
        if (idx == 1) return 8.0 / 16.0;
        if (idx == 2) return 2.0 / 16.0;
        if (idx == 3) return 10.0 / 16.0;
        if (idx == 4) return 12.0 / 16.0;
        if (idx == 5) return 4.0 / 16.0;
        if (idx == 6) return 14.0 / 16.0;
        if (idx == 7) return 6.0 / 16.0;
        if (idx == 8) return 3.0 / 16.0;
        if (idx == 9) return 11.0 / 16.0;
        if (idx == 10) return 1.0 / 16.0;
        if (idx == 11) return 9.0 / 16.0;
        if (idx == 12) return 15.0 / 16.0;
        if (idx == 13) return 7.0 / 16.0;
        if (idx == 14) return 13.0 / 16.0;
        return 5.0 / 16.0;
      }

      // Cellular Voronoi caustics pattern
      float voronoiCaustic(vec2 uv) {
        vec2 g = floor(uv);
        vec2 f = fract(uv);
        float minDist = 1.0;
        for (int y = -1; y <= 1; y++) {
          for (int x = -1; x <= 1; x++) {
            vec2 lattice = vec2(float(x), float(y));
            float h = hash21(g + lattice);
            vec2 offset = 0.5 + 0.42 * sin(uTime * uCausticsSpeed * 1.6 + 6.2831 * vec2(h, fract(h * 17.3)));
            float d = length(lattice + offset - f);
            minDist = min(minDist, d);
          }
        }
        return pow(clamp(minDist, 0.0, 1.0), 2.4);
      }

      // Interlocking Voronoi cell-edge caustic web (F2 - F1) for crystal forest streams
      float voronoiCausticWeb(vec2 uv) {
        vec2 g = floor(uv);
        vec2 f = fract(uv);
        float f1 = 8.0;
        float f2 = 8.0;
        for (int y = -1; y <= 1; y++) {
          for (int x = -1; x <= 1; x++) {
            vec2 lattice = vec2(float(x), float(y));
            float h = hash21(g + lattice);
            vec2 offset = 0.5 + 0.38 * sin(uTime * uCausticsSpeed * 1.1 + 6.2831 * vec2(h, fract(h * 19.7)));
            float d = length(lattice + offset - f);
            if (d < f1) {
              f2 = f1;
              f1 = d;
            } else if (d < f2) {
              f2 = d;
            }
          }
        }
        float edge = clamp(f2 - f1, 0.0, 1.0);
        return 1.0 - smoothstep(0.02, 0.14, edge);
      }

      // Compute analytical waterfall curtain silhouette (screenY: 0=top, 1=bottom)
      float evaluateWaterfallCurtain(vec2 suv, float time, out float dropProgress, out float lipCurve, out float rockSplitMask) {
        float sx = suv.x;
        float sy = 1.0 - suv.y;

        lipCurve = (uSceneMode == 3)
          ? 0.315 + sin(sx * 10.5) * 0.010 + (noise2D(vec2(sx * 18.0, 2.3)) - 0.5) * 0.014
          : 0.295 + sin(sx * 12.0) * 0.011 + (noise2D(vec2(sx * 18.0, 2.3)) - 0.5) * 0.014;

        float baseY = (uSceneMode == 3) ? 0.72 : 0.642;
        dropProgress = clamp((sy - lipCurve) / max(0.01, baseY - lipCurve), 0.0, 1.6);

        float halfSpan = (uSceneMode == 3 ? 0.185 : 0.205) + min(1.0, dropProgress) * (uSceneMode == 3 ? 0.016 : 0.032);
        float centerX = 0.495;
        float edgeWobble = (noise2D(vec2(sy * 14.0 - time * 2.4, sx * 8.5)) - 0.5) * 0.024 * clamp(dropProgress, 0.0, 1.0);
        float dx = abs(sx - centerX) + edgeWobble;
        float sideMask = 1.0 - smoothstep(halfSpan - 0.026, halfSpan + 0.008, dx);

        // Central mossy divider boulder parting the upper cascade into dramatic twin streams
        float splitX = (uSceneMode == 3) ? 0.545 : 0.552;
        float splitHalfW = mix(0.044, 0.012, smoothstep(0.0, 0.28, dropProgress));
        float splitYMask = 1.0 - smoothstep(0.22, 0.38, dropProgress);
        float inSplitGap = (1.0 - smoothstep(splitHalfW - 0.012, splitHalfW + 0.008, abs(sx - splitX))) * splitYMask;
        rockSplitMask = inSplitGap;

        float topMask = smoothstep(lipCurve - 0.026, lipCurve + 0.014, sy);
        float botFade = (uSceneMode == 3)
          ? (1.0 - smoothstep(0.70, 1.24, dropProgress))
          : (1.0 - smoothstep(0.95, 1.08, dropProgress));

        return clamp(sideMask * topMask * botFade * (1.0 - inSplitGap * 0.94), 0.0, 1.0);
      }

      // Billowing pixel-art cloud/mist dome field for Waterfall → Sky dissolution
      void evaluateSkyMistClouds(vec2 suv, float time, float dither, out float outAlpha, out vec3 outColor) {
        float sx = suv.x;
        float sy = 1.0 - suv.y; // 0=top, 1=bottom
        float spread = clamp(uMistCloudSpread, 0.25, 1.3);

        // Layered billowing puff nodes radiating outward from the falling water core
        float cloudField = 0.0;
        float topShadeAcc = 0.0;
        float wAcc = 0.0001;

        for (int i = 0; i < 12; i++) {
          float fi = float(i);
          float frac = (fi - 5.5) / 5.5; // [-1 .. +1]
          float row = mod(fi, 3.0); // 0=front/core, 1=upper curl, 2=lower deep bank
          float sway = sin(time * (0.48 + 0.14 * row) + fi * 1.9) * 0.025;
          float rollY = cos(time * (0.62 + 0.10 * mod(fi, 2.0)) + fi * 2.4) * 0.016;
          float breath = 1.0 + 0.09 * sin(time * 0.95 + fi * 1.7);

          float cx = 0.495 + frac * (0.34 * spread) + sway;
          float cy = (row < 0.5 ? 0.77 : (row < 1.5 ? 0.70 + abs(frac) * 0.08 : 0.84 + abs(frac) * 0.05)) + rollY;
          float rad = (row < 0.5 ? 0.125 : (row < 1.5 ? 0.095 : 0.135)) * (0.82 + 0.26 * spread) * breath;
          // Slightly wider ellipses so puffs read as rolling RPG sky clouds
          vec2 dv = vec2((sx - cx) / 1.25, (sy - cy) / 0.88);
          float dist = length(dv);
          float puff = clamp(1.0 - dist / max(0.02, rad), 0.0, 1.0);
          if (puff > cloudField) {
            cloudField = puff;
          }
          // Vertical dome shading (top of puff catches light from the sky & falling spray)
          float localLit = clamp(0.65 - (sy - cy) / max(0.02, rad) * 0.95, 0.0, 1.0);
          topShadeAcc += localLit * puff;
          wAcc += puff;
        }

        // Secondary curling misty turbulence around the cloud edges
        float mNoise1 = noise2D(vec2(sx * 11.0 - sin(time * 0.22) * 0.5, sy * 16.0 - time * 0.45));
        float mNoise2 = noise2D(vec2(sx * 22.0 + time * 0.30, sy * 26.0 - time * 0.85));
        float billow = cloudField * 0.95 + (mNoise1 * 0.65 + mNoise2 * 0.35 - 0.35) * 0.28 * smoothstep(0.02, 0.38, cloudField);

        float densityCut = clamp(0.26 - (uMistCloudDensity - 0.85) * 0.20, 0.05, 0.48);
        float rawAlpha = smoothstep(densityCut, densityCut + 0.28, billow) * clamp(uMistCloudDensity, 0.0, 1.25);

        // Soft top-facing billowing fade toward the falling stream & lower atmospheric horizon fade
        float litVal = clamp((topShadeAcc / wAcc) + (mNoise1 - 0.5) * 0.22 + dither * 0.85, 0.0, 1.0);
        float steppedLit = clamp(floor(litVal * 5.0 + 0.5) / 5.0, 0.0, 1.0);

        // Base style-matched cloud colors (adapts cleanly to all 33 presets!)
        vec3 cloudHi = mix(uFoamColor, vec3(1.0), 0.16);
        vec3 cloudMid = mix(uShallowColor, uFoamColor, 0.58);
        vec3 cloudLo = mix(uMidColor, uSkyBotColor, 0.44);
        vec3 cCol = (steppedLit > 0.55)
          ? mix(cloudMid, cloudHi, (steppedLit - 0.55) / 0.45)
          : mix(cloudLo, cloudMid, steppedLit / 0.55);

        // Qi Rivers: breathing luminous jade/cyan vapor clouds
        if (uQiGlowIntensity > 0.01) {
          float qBreath = 0.38 + 0.62 * (sin(time * uQiBreathSpeed * 1.25) * 0.5 + 0.5);
          cCol = mix(cCol, mix(uQiGlowColor, vec3(1.0), 0.22), qBreath * steppedLit * uQiGlowIntensity * 0.52);
        }

        // Curse Rivers: thick billowing soot-black mist clouds with rim halo
        if (uCurseGlowIntensity > 0.01 || uCurseSmokeIntensity > 0.01) {
          float curseAmt = clamp(max(uCurseGlowIntensity, uCurseSmokeIntensity), 0.0, 1.0);
          vec3 darkCore = vec3(0.032, 0.030, 0.048);
          vec3 darkMid = mix(darkCore, mix(uCurseRimColor, uDeepColor, 0.45), 0.48);
          vec3 darkHi = mix(uCurseRimColor, uFoamColor, 0.35);
          vec3 curseCloud = (steppedLit > 0.62)
            ? mix(darkMid, darkHi, (steppedLit - 0.62) / 0.38)
            : mix(darkCore, darkMid, steppedLit / 0.62);
          cCol = mix(cCol, curseCloud, curseAmt * 0.90);
        }

        outAlpha = clamp(floor(rawAlpha * 6.0 + dither * 0.9) / 6.0, 0.0, 0.97);
        outColor = cCol;
      }

      void main() {
        // Snap UV to exact pixel grid for authentic 2D pixel-art consistency
        vec2 pixelCoord = floor(vUv * uResolution);
        vec2 snappedUv = (pixelCoord + 0.5) / uResolution;
        vec2 texel = 1.0 / uResolution;
        float screenY = 1.0 - snappedUv.y;

        // Sample Depth & Flow Data Map (R=depth, G=flowX, B=flowY, A=obstacleMask)
        vec4 df = texture2D(uDepthFlowMap, snappedUv);
        float rawDepth = df.r * 1.4;
        vec2 mapFlow = df.gb * 2.0 - 1.0;
        vec2 flowDir = normalize(mix(mapFlow, uFlowDirection, (uSceneMode == 0) ? 0.35 : 0.08) + vec2(0.0001));
        float obsMask = df.a;

        // Pre-compute Waterfall Curtain, Plunge Boil, Spray & Sky Cloud Mist overlays (Modes 2 & 3)
        vec3 wfOverlayCol = vec3(0.0);
        float wfOverlayAlpha = 0.0;
        float wfFoamOut = 0.0;

        if (uSceneMode == 2 || uSceneMode == 3) {
          float fallT = uTime * max(0.15, uWaterfallSpeed * max(0.35, uFlowSpeed));
          float wfDither = ((bayer4x4(pixelCoord) - 0.5) * uDitherStrength) / max(3.0, uToonBands);
          float dropProg = 0.0;
          float lipY = 0.30;
          float rockSplit = 0.0;
          float curtainMask = evaluateWaterfallCurtain(snappedUv, fallT, dropProg, lipY, rockSplit);

          // Fast vertical parallax water streaks plunging downward
          float colA = noise2D(vec2(snappedUv.x * 38.0, screenY * 9.0 - fallT * 4.8));
          float colB = noise2D(vec2(snappedUv.x * 68.0 + 4.3, screenY * 14.0 - fallT * 7.2));
          float colC = noise2D(vec2(snappedUv.x * 112.0 - 2.1, screenY * 22.0 - fallT * 10.0));
          float vStream = colA * 0.45 + colB * 0.36 + colC * 0.19;

          // In Sky Mode (3), break lower stream apart into vertical ribbons before hitting clouds
          float breakFactor = (uSceneMode == 3)
            ? mix(1.0, smoothstep(0.24, 0.72, vStream + 0.18), smoothstep(0.42, 1.02, dropProg))
            : 1.0;
          float cAlpha = curtainMask * breakFactor;

          if (cAlpha > 0.01) {
            float thickVal = clamp(0.45 + (vStream - 0.5) * 0.65 + wfDither, 0.0, 1.0);
            float steppedFall = clamp(floor(thickVal * uToonBands + 0.5) / uToonBands, 0.0, 1.0);
            vec3 fallCol = mix(uDeepColor, uMidColor, clamp(steppedFall * 1.1, 0.0, 1.0));
            fallCol = mix(fallCol, uShallowColor, smoothstep(0.32, 0.78, steppedFall));

            // Bright rushing whitewater ribbons & cresting cliff-lip roller foam
            float whiteRibbon = smoothstep(0.62, 0.86, vStream) * (0.62 + 0.38 * uFoamIntensity);
            float lipRoller = (1.0 - smoothstep(0.0, 0.13, dropProg)) * (0.75 + 0.25 * colB);
            float splitFoam = smoothstep(0.10, 0.68, rockSplit) * 0.90;
            float sideCrest = smoothstep(0.14, 0.36, abs(snappedUv.x - 0.495) / 0.195) * (1.0 - cAlpha) * 0.4;
            float wfFoam = clamp((whiteRibbon * 0.72 + lipRoller * 0.92 + splitFoam + sideCrest) * max(0.35, uFoamIntensity), 0.0, 0.96);

            // Forest Test silky vertical line highlights & falling 4-point star sparkles
            if (uShoreRibbonIntensity > 0.01) {
              float silkLines = step(0.76, colB) * 0.45 * uShoreRibbonIntensity;
              wfFoam = clamp(wfFoam + silkLines, 0.0, 0.98);
            }
            if (uCausticWebMode > 0.01) {
              float web = voronoiCausticWeb(vec2(snappedUv.x * 16.0, screenY * 10.0 - fallT * 3.8));
              fallCol += mix(uShallowColor, uFoamColor, 0.65) * web * uCausticWebMode * 0.45;
            }
            if (uStarGlintIntensity > 0.01) {
              vec2 sc = snappedUv * vec2(12.0, 16.0) - vec2(0.0, -fallT * 2.1);
              vec2 cid = floor(sc);
              vec2 cf = fract(sc) - 0.5;
              float r = hash21(cid + 9.1);
              if (r > 0.76) {
                float tw = pow(max(0.0, sin(uTime * 4.5 + r * 20.0)), 3.0);
                float sp = (1.0 - smoothstep(0.0, 0.07, abs(cf.x))) * (1.0 - smoothstep(0.0, 0.28, abs(cf.y)))
                  + (1.0 - smoothstep(0.0, 0.07, abs(cf.y))) * (1.0 - smoothstep(0.0, 0.28, abs(cf.x)));
                fallCol = mix(fallCol, mix(vec3(1.0), uCurseRimColor, smoothstep(0.05, 0.55, uCurseGlowIntensity)), clamp(sp * tw * uStarGlintIntensity, 0.0, 1.0));
              }
            }

            // Qi Rivers: breathing inner glowing veins plunging downward
            if (uQiGlowIntensity > 0.01) {
              float qWave = sin(uTime * uQiBreathSpeed * 1.4 - dropProg * 4.5) * 0.5 + 0.5;
              float qCore = smoothstep(0.32, 0.85, colA) * (0.35 + 0.65 * qWave) * uQiGlowIntensity;
              fallCol = mix(fallCol, uQiGlowColor, clamp(qCore * 0.65, 0.0, 0.85));
              fallCol += uQiGlowColor * qCore * 0.22;
            }

            // Curse Rivers: dark void falling curtain with pulsing black-light rim
            if (uCurseGlowIntensity > 0.01) {
              float cv = smoothstep(0.28, 0.74, colA * 0.6 + colB * 0.4);
              fallCol = mix(fallCol, vec3(0.015, 0.014, 0.026), clamp(cv * 0.82 * uCurseGlowIntensity, 0.0, 0.9));
              float rim = (1.0 - smoothstep(0.0, 0.16, abs(colA - 0.35)));
              fallCol = mix(fallCol, uCurseRimColor, clamp(rim * 0.55 * uCurseGlowIntensity, 0.0, 0.7));
            }

            fallCol = mix(fallCol, uFoamColor, wfFoam);
            wfOverlayCol = fallCol;
            wfOverlayAlpha = clamp(cAlpha * (0.80 + 0.18 * wfFoam), 0.0, 0.98);
            wfFoamOut = wfFoam * cAlpha;
          }

          // Waterfall → Ground (2): Churning whitewater plunge boil & splash droplets at cliff foot
          if (uSceneMode == 2) {
            float boilBand = (1.0 - smoothstep(0.0, 0.055, abs(screenY - 0.642)))
              * (1.0 - smoothstep(0.18, 0.27, abs(snappedUv.x - 0.495)));
            float boilNoise = noise2D(vec2(snappedUv.x * 28.0 + sin(fallT * 2.2), screenY * 32.0 - fallT * 3.8));
            float boilAlpha = smoothstep(0.28, 0.65, boilBand + boilNoise * 0.34 * boilBand) * max(0.35, uFoamIntensity);

            // Pixel splash droplets jumping around the plunge impact zone
            vec2 spGrid = floor(vec2(snappedUv.x * uResolution.x * 0.5, (screenY + fract(uTime * 1.65) * 0.04) * uResolution.y * 0.5));
            float spRnd = hash21(spGrid + floor(uTime * 6.0));
            float sprayZone = (1.0 - smoothstep(0.0, 0.085, abs(screenY - 0.615)))
              * (1.0 - smoothstep(0.16, 0.31, abs(snappedUv.x - 0.495)));
            float sprayDots = step(1.0 - 0.14 * uSprayIntensity, spRnd) * smoothstep(0.1, 0.6, sprayZone);

            // Soft low-lying mist halo right at the impact foot
            float baseMist = smoothstep(0.0, 0.55, boilBand) * 0.35 * clamp(uMistCloudDensity, 0.0, 1.2);
            vec3 boilCol = mix(mix(uShallowColor, uFoamColor, 0.72), uFoamColor, clamp(boilAlpha * 0.9, 0.0, 1.0));
            if (uCurseGlowIntensity > 0.01) {
              boilCol = mix(boilCol, mix(vec3(0.04, 0.04, 0.07), uCurseRimColor, 0.55), uCurseGlowIntensity * 0.68);
            }
            float pAlpha = clamp(boilAlpha * 0.92 + sprayDots * 0.85 + baseMist, 0.0, 0.96);
            if (pAlpha > wfOverlayAlpha) {
              wfOverlayCol = mix(wfOverlayCol, boilCol, clamp(pAlpha / max(0.01, pAlpha + wfOverlayAlpha * 0.3), 0.0, 1.0));
              wfOverlayAlpha = clamp(max(wfOverlayAlpha, pAlpha), 0.0, 0.98);
              wfFoamOut = max(wfFoamOut, pAlpha);
            }
          }

          // Waterfall → Sky (3): Sparkling falling spray + Billowing pixel-art cloud/mist cluster!
          if (uSceneMode == 3) {
            // Drifting falling spray droplets flaking off the waterfall into thin air
            vec2 drGrid = floor(vec2(snappedUv.x * uResolution.x * 0.55, (screenY - uTime * 0.45 * uWaterfallSpeed) * uResolution.y * 0.55));
            float drRnd = hash21(drGrid);
            float dropBand = smoothstep(0.36, 0.54, screenY) * (1.0 - smoothstep(0.76, 0.92, screenY))
              * (1.0 - smoothstep(0.18, 0.34, abs(snappedUv.x - 0.495)));
            float sprayDot = step(1.0 - 0.16 * uSprayIntensity, drRnd) * dropBand;
            if (sprayDot > 0.01) {
              vec3 drCol = mix(uFoamColor, uQiGlowColor, clamp(uQiGlowIntensity * 0.65, 0.0, 0.7));
              if (uCurseGlowIntensity > 0.01) drCol = mix(drCol, uCurseRimColor, uCurseGlowIntensity * 0.72);
              wfOverlayCol = mix(wfOverlayCol, drCol, 0.85);
              wfOverlayAlpha = max(wfOverlayAlpha, sprayDot * 0.85);
              wfFoamOut = max(wfFoamOut, sprayDot * 0.85);
            }

            // Billowing mist-cloud bank at the falling end (embun mengepul seperti kumpulan awan)
            float mistAlpha = 0.0;
            vec3 mistCol = vec3(0.0);
            evaluateSkyMistClouds(snappedUv, uTime, wfDither, mistAlpha, mistCol);
            if (mistAlpha > 0.01) {
              wfOverlayCol = mix(wfOverlayCol, mistCol, clamp(mistAlpha * 1.15, 0.0, 1.0));
              wfOverlayAlpha = clamp(max(wfOverlayAlpha, mistAlpha), 0.0, 0.98);
              wfFoamOut = max(wfFoamOut, mistAlpha);
            }
          }
        }

        // Debug View 2: Flow Map Vectors
        if (uDebugMode == 2) {
          vec2 drawDir = (wfOverlayAlpha > 0.2 && screenY > 0.30 && screenY < 0.66) ? vec2(0.0, -1.0) : flowDir;
          vec2 gridCell = mod(pixelCoord, 12.0) - 6.0;
          float arrow = step(length(gridCell - drawDir * clamp(dot(gridCell, drawDir), -4.0, 4.0)), 1.1);
          vec3 flowCol = vec3(drawDir * 0.5 + 0.5, 0.65);
          gl_FragColor = vec4(mix(flowCol, vec3(1.0, 1.0, 0.3), arrow * 0.8), (rawDepth > 0.002 || wfOverlayAlpha > 0.15) ? 0.92 : 0.20);
          return;
        }

        // Handle pixels outside river/lake/plunge-pool water (dry cliff wall or open sky)
        if (rawDepth <= 0.002) {
          if (wfOverlayAlpha > 0.01) {
            if (uDebugMode == 1) {
              gl_FragColor = vec4(vec3(0.25, 0.72, 0.82), wfOverlayAlpha);
              return;
            }
            if (uDebugMode == 3) {
              gl_FragColor = vec4(vec3(0.06, 0.09, 0.14), wfOverlayAlpha * 0.5);
              return;
            }
            if (uDebugMode == 4) discard;
            if (uDebugMode == 5) {
              gl_FragColor = vec4(mix(vec3(0.05, 0.08, 0.12), uFoamColor, wfFoamOut), wfOverlayAlpha);
              return;
            }
            gl_FragColor = vec4(wfOverlayCol, wfOverlayAlpha);
            return;
          }
          discard;
        }

        // Debug View 4: Underwater Riverbed Only
        if (uDebugMode == 4) {
          discard;
        }

        // Debug View 1: Raw Depth Buffer
        if (uDebugMode == 1) {
          float dNorm = clamp(rawDepth / 1.35, 0.0, 1.0);
          vec3 depthViz = mix(vec3(0.95, 0.92, 0.55), vec3(0.04, 0.22, 0.42), dNorm);
          gl_FragColor = vec4(depthViz, 0.95);
          return;
        }

        // 1. Directional Flow Coordinates, Turbulence & Kármán Vortex Eddies
        float t = uTime * uFlowSpeed;
        vec2 perpDir = vec2(-flowDir.y, flowDir.x);
        float along = dot(snappedUv * vec2(1.0, 1.5), flowDir);
        float across = dot(snappedUv * vec2(1.0, 1.5), perpDir);

        float turbWave = (noise2D(vec2(along * 18.0 - t * 2.8, across * 24.0 + t * 1.1)) - 0.5) * uTurbulenceIntensity;
        float streak1 = noise2D(vec2(along * 14.0 * uStreakFrequency - t * 2.4, across * 44.0 * uStreakFrequency + sin(along * 10.0 - t) * 1.4 + turbWave * 3.0));
        float streak2 = noise2D(vec2(along * 26.0 * uStreakFrequency - t * 3.6, across * 72.0 * uStreakFrequency - cos(along * 16.0 - t * 1.5) * 1.2 - turbWave * 2.5));
        float flowPattern = mix(streak1, streak2, 0.45);

        // Kármán vortex eddies downstream of obstacles
        float eddyPhase = sin(along * 42.0 * uEddyFrequency - t * 4.5 + across * 28.0 * uEddyFrequency) * cos(across * 36.0 * uEddyFrequency - t * 3.2);
        float eddyMask = smoothstep(0.12, 0.88, obsMask) * uEddyIntensity * (0.4 + 0.6 * uWakeLength);
        flowPattern = mix(flowPattern, 0.5 + 0.5 * eddyPhase, clamp(eddyMask * 0.55, 0.0, 0.85));

        // 2. Interactive Circular Ripples, Contact Ripples & Dissipation
        float rippleWave = 0.0;
        vec2 rippleOffset = vec2(0.0);
        for (int i = 0; i < 16; i++) {
          vec4 rp = uRipples[i];
          float age = (uTime - rp.z) * uRippleSpeed;
          if (age > 0.0 && age < 2.8 && rp.w > 0.001) {
            vec2 diff = (snappedUv - rp.xy) * vec2(1.0, 1.5);
            float dist = length(diff);
            float radius = age * 0.14;
            float ringDist = abs(dist - radius);
            float env = exp(-age * uRippleDissipation) * exp(-ringDist * 58.0) * rp.w * uRippleAmplitude;
            float osc = sin((dist - radius) * 155.0 * uRippleFrequency);
            rippleWave += osc * env;
            rippleOffset += normalize(diff + vec2(0.0001)) * osc * env * 0.016;
          }
        }

        // Ambient contact ripples around partially submerged stones
        if (obsMask > 0.30 && uContactRippleIntensity > 0.01) {
          float stonePulse = sin(obsMask * 34.0 * uRippleFrequency - uTime * uRippleSpeed * 3.4)
            * smoothstep(0.30, 0.92, obsMask) * (1.0 - smoothstep(0.92, 1.0, obsMask));
          rippleWave += stonePulse * 0.28 * uContactRippleIntensity;
          rippleOffset += perpDir * stonePulse * 0.0035 * uContactRippleIntensity;
        }

        // 3. Depth-Based Color Absorption & Ordered Bayer Dithering
        float effDepth = clamp(rawDepth * uDepthScale + (flowPattern - 0.5) * 0.09 * uStreakIntensity, 0.0, 1.5);
        float dither = ((bayer4x4(pixelCoord) - 0.5) * uDitherStrength) / max(3.0, uToonBands);
        float bandedDepth = clamp(floor((effDepth + dither) * uToonBands + 0.5) / uToonBands, 0.0, 1.25);

        vec3 waterCol;
        if (bandedDepth < 0.42) {
          waterCol = mix(uShallowColor, uMidColor, bandedDepth / 0.42);
        } else {
          waterCol = mix(uMidColor, uDeepColor, clamp((bandedDepth - 0.42) / 0.68, 0.0, 1.0));
        }

        // Flow-aligned current highlights & specular surface glints
        float streakHi = smoothstep(0.62, 0.88, flowPattern) * uStreakIntensity * 0.26;
        waterCol = mix(waterCol, uFoamColor, streakHi * (0.4 + 0.6 * (1.0 - clamp(rawDepth, 0.0, 1.0))));

        // Crisp pixel-snapped specular glints on wave crests
        if (uSpecularIntensity > 0.01 && uGlintDensity > 0.01) {
          float glintNoise = hash21(pixelCoord + floor(vec2(along * 18.0 - t * 3.0, across * 18.0)));
          float waveCrest = smoothstep(0.58, 0.86, flowPattern + rippleWave * 0.35);
          float glintMask = step(1.0 - uGlintDensity * 0.14, glintNoise) * waveCrest * uSpecularIntensity;
          waterCol = mix(waterCol, uFoamColor, clamp(glintMask, 0.0, 0.95));
        }

        // Twinkling 4-point starlight / diamond sparkles (+) across flowing currents
        if (uStarGlintIntensity > 0.01 && uGlintDensity > 0.01) {
          vec2 cellScale = vec2(14.0, 21.0);
          vec2 driftUv = snappedUv * cellScale - flowDir * uTime * 0.22;
          vec2 cellId = floor(driftUv);
          vec2 cellF = fract(driftUv) - 0.5;
          float rnd = hash21(cellId + 31.7);
          if (rnd > 1.0 - (0.08 + uGlintDensity * 0.28)) {
            float phase = hash21(cellId + 7.3) * 6.2831;
            float tSin = max(0.0, sin(uTime * (2.4 + rnd * 2.1) + phase));
            float twinkle = tSin * tSin * tSin;
            vec2 starPos = (vec2(hash21(cellId + 11.1), hash21(cellId + 23.4)) - 0.5) * 0.42;
            vec2 d = abs(cellF - starPos);
            float rayLen = max(0.06, 0.34 * (0.4 + 0.6 * twinkle));
            float spikeX = (1.0 - smoothstep(0.0, 0.055, d.y)) * (1.0 - smoothstep(0.0, rayLen, d.x));
            float spikeY = (1.0 - smoothstep(0.0, 0.055, d.x)) * (1.0 - smoothstep(0.0, rayLen, d.y));
            float core = 1.0 - smoothstep(0.0, 0.11, length(d));
            float starMask = clamp((spikeX + spikeY + core) * twinkle, 0.0, 1.0);
            vec3 starColor = mix(vec3(1.0, 0.99, 0.93), uCurseRimColor, smoothstep(0.05, 0.55, uCurseGlowIntensity));
            waterCol = mix(waterCol, starColor, starMask * uStarGlintIntensity * smoothstep(0.04, 0.22, rawDepth));
          }
        }

        // 4. Underwater Suspended Particles & Cellular Caustics
        if (uParticleDensity > 0.01) {
          vec2 pGrid = floor((snappedUv - flowDir * uTime * uParticleSpeed * 0.04) * uResolution * 0.5);
          float pRand = hash21(pGrid);
          float pDot = step(1.0 - uParticleDensity * 0.06, pRand) * exp(-rawDepth * 1.2) * uUnderwaterVisibility;
          waterCol = mix(waterCol, mix(uShallowColor, uFoamColor, 0.55), pDot * 0.45);
        }

        if (uShowCaustics > 0.5 && uCausticsIntensity > 0.01) {
          vec2 cUv = snappedUv * vec2(18.0, 27.0) * uCausticsScale - flowDir * t * 1.4 + rippleOffset * 28.0 * uRippleDistortion;
          float cRaw = voronoiCaustic(cUv);
          float cStepped = step(0.42, cRaw) * 0.65 + step(0.68, cRaw) * 0.35;
          float depthFade = exp(-rawDepth * 1.45) * uClarity * uUnderwaterVisibility;
          waterCol += uFoamColor * cStepped * uCausticsIntensity * depthFade * 0.45 * (1.0 - uCausticWebMode * 0.55);

          if (uCausticWebMode > 0.01) {
            vec2 webUv = snappedUv * vec2(12.0, 18.0) * uCausticsScale - flowDir * t * 0.65 + rippleOffset * 20.0 * uRippleDistortion;
            float webEdge = voronoiCausticWeb(webUv);
            float webFade = mix(exp(-rawDepth * 0.55), 1.0, 0.35) * (0.45 + 0.55 * uUnderwaterVisibility);
            vec3 causticTint = mix(uShallowColor, uFoamColor, 0.68);
            waterCol += causticTint * webEdge * uCausticsIntensity * uCausticWebMode * webFade * 0.58;
          }
        }

        // 4.5 Inner-Water Qi Breathing Light Glow & Curse Black-Light Aura
        if (uQiGlowIntensity > 0.01) {
          float breathWave = sin(uTime * uQiBreathSpeed * 1.35) * 0.5 + 0.5;
          float spatialPulse = sin(along * 6.5 - uTime * uQiBreathSpeed * 0.85) * 0.5 + 0.5;
          float qiBreath = mix(0.18, 1.0, 0.70 * breathWave + 0.30 * spatialPulse);
          float innerMask = smoothstep(0.08, 0.52, rawDepth);
          float vein1 = noise2D(vec2(along * 8.0 - t * 0.8, across * 13.0 + sin(along * 5.0 - t * 0.5) * 0.6));
          float vein2 = noise2D(vec2(along * 15.0 - t * 1.2, across * 22.0 - t * 0.35));
          float qiCore = smoothstep(0.28, 0.86, mix(vein1, vein2, 0.42));
          float qiStep = clamp(floor((qiCore * 0.75 + 0.25) * 5.0 + dither * 0.8) / 5.0, 0.0, 1.0);
          float qiAmount = clamp(innerMask * qiBreath * (0.28 + 0.52 * qiStep) * uQiGlowIntensity, 0.0, 0.85);
          vec3 qiCoreCol = mix(uQiGlowColor, vec3(1.0), smoothstep(0.68, 1.0, qiStep) * 0.35);
          waterCol = mix(waterCol, qiCoreCol, qiAmount * 0.55);
          waterCol += uQiGlowColor * innerMask * qiBreath * qiStep * uQiGlowIntensity * 0.24;
        }

        if (uCurseGlowIntensity > 0.01) {
          float curseWave = sin(uTime * uQiBreathSpeed * 1.15 + 1.2) * 0.5 + 0.5;
          float curseDrift = sin(along * 7.0 + uTime * uQiBreathSpeed * 0.70) * 0.5 + 0.5;
          float curseBreath = mix(0.28, 1.0, 0.65 * curseWave + 0.35 * curseDrift);
          float darkField1 = noise2D(vec2(along * 7.0 - t * 0.6, across * 11.0));
          float darkField2 = noise2D(vec2(along * 14.0 - t * 1.1, across * 18.0 + 2.3));
          float darkCoreField = mix(darkField1, darkField2, 0.45);
          float voidPool = smoothstep(0.10, 0.55, rawDepth) * smoothstep(0.22, 0.68, darkCoreField) * curseBreath;
          float rimHalo = smoothstep(0.06, 0.42, rawDepth) * (1.0 - smoothstep(0.0, 0.20, abs(darkCoreField - 0.34))) * curseBreath;
          waterCol = mix(waterCol, vec3(0.015, 0.012, 0.024), clamp(voidPool * 0.85 * uCurseGlowIntensity, 0.0, 0.92));
          waterCol = mix(waterCol, uCurseRimColor * 0.85, clamp(rimHalo * 0.52 * uCurseGlowIntensity, 0.0, 0.68));
        }

        // 5. Above-Water Surface Reflections (Vertically Mirrored Scanline Sampling)
        vec3 reflColor = vec3(0.0);
        float reflAlpha = 0.0;
        if (uShowReflections > 0.5 && uReflStrength > 0.01) {
          float waveDistX = (flowPattern - 0.5) * 0.012 * uReflDistort + rippleOffset.x * 1.8 * uRippleDistortion;
          float waveDistY = sin(along * 38.0 - t * 2.8) * 0.004 * uReflDistort + rippleOffset.y * 1.2 * uRippleDistortion;

          // Step upward in UV space toward banks, trees, character & protruding stone caps
          float foundDist = -1.0;
          float maxSteps = 56.0;
          for (int s = 1; s <= 56; s++) {
            float stepNorm = float(s) / maxSteps;
            vec2 probeUv = snappedUv + vec2(0.0, float(s) * texel.y);
            if (probeUv.y > 1.0) break;
            float probeDepth = texture2D(uDepthFlowMap, probeUv).r * 1.4;
            if (probeDepth <= 0.002) {
              float scanWave = sin((probeUv.y - snappedUv.y) * 180.0 - uTime * 3.8 * max(0.3, uFlowSpeed)) * 0.004 * uReflDistort;
              float mirrorY = probeUv.y + float(s) * texel.y * 0.85 + waveDistY;
              vec2 sampleUv = clamp(vec2(snappedUv.x + waveDistX * (0.4 + stepNorm) + scanWave, mirrorY), vec2(0.0), vec2(1.0));
              sampleUv = (floor(sampleUv * uResolution) + 0.5) / uResolution;
              vec4 aboveSample = texture2D(uAboveWaterMap, sampleUv);
              if (aboveSample.a > 0.15) {
                float distFade = pow(max(0.0001, 1.0 - stepNorm), 1.35);
                reflColor = mix(aboveSample.rgb, uMidColor, 0.22 + 0.28 * stepNorm);
                reflAlpha = clamp(aboveSample.a * distFade * uReflStrength, 0.0, 0.92);
                foundDist = stepNorm;
              }
              break;
            }
          }

          // Fallback sample for taller overhanging canopy/bank silhouettes
          if (foundDist < 0.0) {
            vec2 canopyUv = vec2(snappedUv.x + waveDistX, min(1.0, snappedUv.y + 0.14 + waveDistY));
            canopyUv = (floor(canopyUv * uResolution) + 0.5) / uResolution;
            vec4 canopySample = texture2D(uAboveWaterMap, canopyUv);
            if (canopySample.a > 0.5) {
              reflColor = mix(canopySample.rgb, uMidColor, 0.48);
              reflAlpha = clamp(canopySample.a * 0.22 * uReflStrength, 0.0, 0.92);
            }
          }
        }

        if (uDebugMode == 3) {
          gl_FragColor = vec4(mix(vec3(0.06, 0.09, 0.14), reflColor + vec3(0.1, 0.3, 0.35), reflAlpha), 0.95);
          return;
        }

        waterCol = mix(waterCol, reflColor, reflAlpha);

        // 6. Shoreline Foam, Obstacle Meniscus, Downstream Wakes & Dissipation
        float foamMask = 0.0;
        if (uShowFoam > 0.5 && uFoamIntensity > 0.01) {
          float ft = uTime * uFoamSpeed * max(0.25, uFlowSpeed);
          float shoreZone = (1.0 - smoothstep(0.01, max(0.02, uShorelineFoamWidth), rawDepth)) * smoothstep(0.002, 0.018, rawDepth);
          float shoreNoise = noise2D(vec2(along * 32.0 - ft * 2.0, across * 32.0));
          float densityThreshold = clamp(0.78 - uFoamDensity * 0.42, 0.25, 0.75);
          foamMask += shoreZone * step(densityThreshold, shoreNoise + 0.18 * sin(uTime * 2.2 + along * 24.0)) * (1.0 - uFoamDissipation * 0.35) * 0.70;

          // Obstacle waterline meniscus & downstream wake trails with dissipation
          float rockRim = smoothstep(0.76, 0.96, obsMask) * (1.0 - smoothstep(0.96, 1.0, obsMask)) * uObstacleFoamIntensity;
          float wakeNoise = noise2D(vec2(along * 22.0 - ft * 3.8, across * 58.0));
          float wakeFade = pow(smoothstep(0.14, 0.80, obsMask), 0.6 + uWakeDissipation * 1.4);
          float wakeTrail = wakeFade * step(densityThreshold + 0.08, wakeNoise) * uWakeLength * uWakeOpacity;
          foamMask += (rockRim * 0.78 + wakeTrail);

          // Hand-drawn double silk shoreline wave ribbons & lacy foam edge
          if (uShoreRibbonIntensity > 0.01) {
            float waveWobble = (noise2D(vec2(along * 18.0 - ft * 1.6, across * 16.0)) - 0.5) * 0.026
              + sin(along * 34.0 - ft * 2.2) * 0.008;
            float dWave = rawDepth + waveWobble;
            float r1 = (1.0 - smoothstep(0.0, 0.018, abs(dWave - 0.048))) * smoothstep(0.008, 0.024, rawDepth);
            float r2 = (1.0 - smoothstep(0.0, 0.014, abs(dWave - 0.125))) * smoothstep(0.05, 0.09, rawDepth)
              * (0.45 + 0.55 * noise2D(vec2(along * 26.0 - ft * 2.5, across * 14.0)));
            float lacyEdge = (1.0 - smoothstep(0.01, 0.075, rawDepth)) * smoothstep(0.006, 0.020, rawDepth)
              * smoothstep(0.45, 0.72, noise2D(vec2(along * 46.0 - ft * 1.9, across * 44.0)));
            foamMask += (r1 * 0.85 + r2 * 0.42 + lacyEdge * 0.48) * uShoreRibbonIntensity;
          }

          // Concentric oval white contact rings expanding around river stones
          if (uContactRingLines > 0.01 && obsMask > 0.25 && obsMask < 0.985) {
            float ringPhase = fract((1.0 - obsMask) * 2.8 - uTime * 0.35 * max(0.35, uRippleSpeed));
            float ringArc = (1.0 - smoothstep(0.0, 0.11, abs(ringPhase - 0.32)))
              * smoothstep(0.28, 0.46, obsMask) * (1.0 - smoothstep(0.84, 0.98, obsMask));
            float collar = smoothstep(0.85, 0.96, obsMask) * (1.0 - smoothstep(0.96, 1.0, obsMask));
            float breakNoise = smoothstep(0.22, 0.52, noise2D(vec2(along * 30.0, across * 30.0 + uTime * 0.5)));
            foamMask += (ringArc * (0.65 + 0.35 * breakNoise) + collar * 0.72) * uContactRingLines;
          }

          // Interactive & contact ripple crest foam glints
          foamMask += clamp(rippleWave * 0.85, 0.0, 0.65);
          foamMask = clamp(foamMask * uFoamIntensity, 0.0, 0.94);
        }

        if (uDebugMode == 5) {
          gl_FragColor = vec4(mix(vec3(0.05, 0.08, 0.12), uFoamColor, max(foamMask, wfFoamOut)), 0.95);
          return;
        }

        waterCol = mix(waterCol, uFoamColor, foamMask);

        // Expanding plunge shockwave rings across ground pool surface (Waterfall → Ground)
        if (uSceneMode == 2 && screenY >= 0.64 && screenY <= 0.90) {
          float pDist = length(vec2((snappedUv.x - 0.495) * 0.85, (screenY - 0.64) * 1.45));
          float ringWave = fract(pDist * 7.0 - uTime * 0.75 * max(0.35, uWaterfallSpeed));
          float shockRing = (1.0 - smoothstep(0.0, 0.12, abs(ringWave - 0.25))) * exp(-pDist * 4.5) * uShowFoam * max(0.3, uFoamIntensity);
          waterCol = mix(waterCol, uFoamColor, clamp(shockRing * 0.55, 0.0, 0.68));
        }

        // 6.5 Curse Billowing Thick Soft Smoke Rising Over the Channel
        float smokeMask = 0.0;
        if (uCurseSmokeIntensity > 0.01) {
          float st = uTime * max(0.35, uQiBreathSpeed) * 0.28;
          vec2 riseUv = snappedUv * vec2(1.0, 1.5);
          vec2 drift1 = riseUv * 5.2 - flowDir * st * 0.55 - vec2(0.0, st * 0.95);
          vec2 drift2 = riseUv * 9.8 - flowDir * st * 0.90 - vec2(sin(riseUv.y * 6.0 - st * 1.4) * 0.35, st * 1.45);
          float s1 = noise2D(drift1 + vec2(0.0, sin(riseUv.x * 7.0 + st) * 0.45));
          float s2 = noise2D(drift2 + vec2(cos(riseUv.y * 8.0 - st) * 0.35, 0.0));
          float s3 = noise2D(riseUv * 16.0 - vec2(st * 0.6, st * 2.0));
          float rawSmoke = s1 * 0.50 + s2 * 0.34 + s3 * 0.16;
          float sBreath = 0.70 + 0.30 * sin(uTime * uQiBreathSpeed * 0.85 + across * 4.5);
          float channelMask = smoothstep(0.02, 0.26, rawDepth);
          float puff = smoothstep(0.34, 0.76, rawSmoke) * channelMask * sBreath;
          float steppedPuff = clamp(floor(puff * 5.0 + dither * 0.9) / 5.0, 0.0, 1.0);
          smokeMask = clamp(steppedPuff * uCurseSmokeIntensity * 0.88, 0.0, 0.88);
          float rimEdge = smoothstep(0.26, 0.44, rawSmoke) * (1.0 - smoothstep(0.46, 0.68, rawSmoke)) * channelMask;
          vec3 smokeCoreCol = vec3(0.022, 0.020, 0.032);
          vec3 smokeCol = mix(smokeCoreCol, mix(uCurseRimColor, vec3(0.22, 0.22, 0.28), 0.55) * 0.62, rimEdge * 0.78);
          waterCol = mix(waterCol, smokeCol, smokeMask);
        }

        // 7. Depth-Based Transparency (Shoreline feather + clarity & underwater visibility)
        float shoreFeather = smoothstep(0.0, 0.038, rawDepth);
        float baseOpacity = mix(0.56, 0.94, clamp(effDepth / 1.15, 0.0, 1.0));
        float visFactor = clamp(uClarity * (0.45 + 0.55 * uUnderwaterVisibility), 0.0, 1.0);
        float clarityMod = mix(1.0, 0.66, visFactor * (1.0 - clamp(rawDepth / 0.95, 0.0, 1.0)));
        float finalAlpha = clamp(shoreFeather * max(baseOpacity * clarityMod, max(reflAlpha * 0.9, max(foamMask, smokeMask * 0.92))), 0.0, 0.98);

        // Blend waterfall curtain cresting lip & plunge boil seamlessly over upper/lower pools
        if (wfOverlayAlpha > 0.01) {
          waterCol = mix(waterCol, wfOverlayCol, clamp(wfOverlayAlpha * 0.96, 0.0, 1.0));
          finalAlpha = clamp(max(finalAlpha, wfOverlayAlpha), 0.0, 0.98);
        }
        gl_FragColor = vec4(waterCol, finalAlpha);
      }
    `;

export const skyBackdropFragmentShader = `
      precision highp float;
      varying vec2 vUv;
      uniform float uTime;
      uniform vec2 uResolution;
      uniform vec3 uSkyTopColor;
      uniform vec3 uSkyBotColor;
      uniform vec3 uCloudTint;
      uniform float uStarAmount;
      uniform float uParchmentMode;
      uniform float uDitherStrength;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }
      float bayer4(vec2 px) {
        vec2 p = mod(floor(px), 4.0);
        int idx = int(p.y) * 4 + int(p.x);
        if (idx == 0) return 0.0 / 16.0; if (idx == 1) return 8.0 / 16.0;
        if (idx == 2) return 2.0 / 16.0; if (idx == 3) return 10.0 / 16.0;
        if (idx == 4) return 12.0 / 16.0; if (idx == 5) return 4.0 / 16.0;
        if (idx == 6) return 14.0 / 16.0; if (idx == 7) return 6.0 / 16.0;
        if (idx == 8) return 3.0 / 16.0; if (idx == 9) return 11.0 / 16.0;
        if (idx == 10) return 1.0 / 16.0; if (idx == 11) return 9.0 / 16.0;
        if (idx == 12) return 15.0 / 16.0; if (idx == 13) return 7.0 / 16.0;
        if (idx == 14) return 13.0 / 16.0; return 5.0 / 16.0;
      }
      void main() {
        vec2 px = floor(vUv * uResolution);
        vec2 uv = (px + 0.5) / uResolution;
        float t = clamp(1.0 - uv.y, 0.0, 1.0);
        float d = (bayer4(px) - 0.5) * 0.14 * uDitherStrength;
        float banded = clamp(floor((t + d) * 6.0 + 0.5) / 6.0, 0.0, 1.0);
        vec3 col = mix(uSkyTopColor, uSkyBotColor, banded);

        // Subtle distant pixel-art cloud bands drifting across the sky behind the falls
        vec2 cUv = vec2(uv.x + uTime * 0.008, uv.y);
        float band1 = smoothstep(0.46, 0.48, sin(cUv.x * 16.0) * 0.06 + (0.48 - uv.y) * 1.4)
          * smoothstep(0.18, 0.25, uv.y) * (1.0 - smoothstep(0.55, 0.68, uv.y));
        float cloudNoise = sin(cUv.x * 24.0 + 1.1) * cos(cUv.x * 9.0);
        float farCloud = step(0.32, cloudNoise * 0.5 + 0.5 - abs(uv.y - 0.34) * 3.2) * (1.0 - uParchmentMode * 0.45);
        col = mix(col, mix(uSkyBotColor, uCloudTint, 0.55), clamp(farCloud * 0.38 + band1 * 0.12, 0.0, 0.5));

        // Aged washi paper fiber texture for Sumi-e Ink Wash / Qi Scroll sky
        if (uParchmentMode > 0.01) {
          float paper = (hash21(floor(px * 0.5)) - 0.5) * 0.06 * uParchmentMode;
          col += vec3(paper);
        }

        // Crisp distant stars for nocturnal / astral / Qi / Curse sky variants
        if (uStarAmount > 0.01) {
          vec2 sCell = floor(px * 0.35);
          float sHash = hash21(sCell + 19.3);
          float twinkle = 0.55 + 0.45 * sin(uTime * (2.0 + sHash * 3.0) + sHash * 30.0);
          float star = step(1.0 - 0.012 * uStarAmount, sHash) * smoothstep(0.18, 0.85, uv.y);
          col = mix(col, uCloudTint, star * twinkle * 0.82);
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `;

// ================= D. TEXTURE GENERATION HELPERS =================
export function createDepthFlowDataTexture({ width, height, samplerFn, existingBytes = null }) {
      const bytes = existingBytes || new Uint8Array(width * height * 4);
      if (!existingBytes && typeof samplerFn === "function") {
        for (let py = 0; py < height; py++) {
          const glRow = height - 1 - py;
          for (let px = 0; px < width; px++) {
            const glIdx = (glRow * width + px) * 4;
            const sample = samplerFn(px / width, py / height, px, py);
            bytes[glIdx] = Math.max(0, Math.min(255, Math.round((sample.depth / 1.4) * 255)));
            bytes[glIdx + 1] = Math.max(0, Math.min(255, Math.round((sample.flowX * 0.5 + 0.5) * 255)));
            bytes[glIdx + 2] = Math.max(0, Math.min(255, Math.round((-sample.flowY * 0.5 + 0.5) * 255)));
            bytes[glIdx + 3] = Math.max(0, Math.min(255, Math.round(sample.obstacleMask * 255)));
          }
        }
      }
      const tex = new THREE.DataTexture(bytes, width, height, THREE.RGBAFormat, THREE.UnsignedByteType);
      tex.flipY = false;
      tex.unpackAlignment = 1;
      tex.minFilter = THREE.NearestFilter;
      tex.magFilter = THREE.NearestFilter;
      tex.needsUpdate = true;
      return tex;
    }

export function createAboveWaterCanvasTexture(sourceCanvas) {
      const tex = new THREE.CanvasTexture(sourceCanvas);
      tex.minFilter = THREE.NearestFilter;
      tex.magFilter = THREE.NearestFilter;
      tex.needsUpdate = true;
      return tex;
    }
