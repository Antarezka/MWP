# Performance log (game area)

Target: 16.67 ms, then 11.11, then 8.33. Same picture; no automatic quality change without the owner's approval.
Server numbers are llvmpipe (software GPU, 2 shared cores): they rank costs, they are **not** phone numbers.

## 2027-01-02 — water pass (`9391e35`, scene "water", 1.03 Mpx canvas, water 463x1000 cells)
| what | before | after |
|---|---|---|
| water shader, interleaved median (two runs) | 81.2 / 85.7 ms | 67.2 / 71.3 ms |
| noise calls per water pixel | 47.8 | 30.4 |
| reflection lookups per water pixel | 20.0 | 15.6 |
| whole frame, separate runs (too noisy to prove a gain) | 137.9 / 147.7 ms | 140.9 / 122.3 ms |

* Picture: frozen-frame old/new comparison of the full frame max difference 0; shader output over 6 frames: 1 pixel of 2.8M.
* Done: the shader looks for object reflections only in columns that hold something; noise that is multiplied by zero is not computed.
* Looked at and not done: spatial grid / whitelist (object selection is ~0.6 ms CPU, already chunked); worker / OffscreenCanvas
  (the game page forbids workers, CI check); baking static noise (only ~2 of ~30 calls are static); periodic noise texture
  (changes the pattern, needs approval); hero reflection column skip (at most ~4 ms on the server, needs an extra GPU pass).
* Open, needs the owner's approval: compute the water at half rate (changes animation cadence).
* Not measured on the phone yet: build `feat/water-three` (workflow_dispatch), then Options > Performance test.
