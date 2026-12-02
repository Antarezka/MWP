---
name: pixelart-safe-assets
description: Plan and prepare consistent non-combat pixel-art character sprites, directional views, locomotion loops, environments, ambient effects and UI assets through the configured PixelLab MCP server.
---

# Pixel-art asset workflow

Use the configured `pixellab` MCP connection only after confirming that it is available in this project.

## Before creating assets

1. Inspect the existing game's sprite dimensions, pixel scale, palette, outline style, shadow rules, camera angle and transparency requirements.
2. Prefer an existing in-game sprite or user-supplied concept as the style reference.
3. Keep the same silhouette, proportions, clothing, accessories, palette and lighting across every view and frame.
4. Confirm the target frame size and output format before generation. Avoid changing canvas size halfway through a set.

## Character and directional views

1. Create or refine one clean character concept first.
2. Generate the requested directional set from that reference.
3. Use this documented 8-direction order unless the game's runtime specifies another order:
   - South
   - South-West
   - West
   - North-West
   - North
   - North-East
   - East
   - South-East
4. Check that the same character identity, outfit, proportions, foot placement and outline survive all eight views.
5. If only one direction is inconsistent, revise that direction against the same source reference rather than regenerating the entire set unnecessarily.

## Non-combat animation and effects

Use the same character reference for idle, walk, run, turn-in-place and other non-combat locomotion states. Maintain frame timing, anchor point, canvas size and a stable loop.

For effects, focus on ambient or environmental visuals such as wind trails, water ripples, floating motes, aura shimmer, portal ambience, lantern glow, weather, light rays and UI feedback. Keep effects non-graphic and separate from the character sheet unless the game specifically needs a combined preview.

## Export and integration checklist

- Confirm transparent pixels remain transparent.
- Confirm every frame uses the same canvas dimensions.
- Confirm directional order matches the runtime's direction index.
- Check that the sprite does not clip at the edges.
- Review animation timing and loop closure.
- Export a sprite sheet and individual frames when the runtime pipeline needs both.
- Store generated assets in the game's established art directory; do not invent a new folder convention without checking the current loader.
- Do not overwrite the original reference source; preserve it and put approved revisions in a separate output location.
- Record the generation asset ID, output path and approval status in the relevant dev tracker.

Never invent successful generation or export results. Report what was actually returned by PixelLab and what still needs manual review.
