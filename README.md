# Dustline: Last Run

An original WebGL desert wasteland racer. Race rival drivers across a sun-baked
highway, drift through corners, burn nitro, and survive explosive collisions.
The game uses procedural geometry and materials; it does not bundle
photogrammetry scans or external 3D libraries.

## Rendering

The WebGL 2 renderer uses procedural approximations for roughness and ambient
occlusion, parallax relief, clearcoat flakes, Fresnel highlights, foliage
translucency, distance fog, heat haze, sun rays, bloom, smoke, and impact
ripples. Reflections, soft shadows, and motion blur are lightweight visual
approximations rather than a full production PBR pipeline; it does not include
photogrammetry assets or true cascaded shadow maps.

## Play

Open `index.html` in a modern browser, or play the public GitHub Pages build:

<https://jillymcdonalds.github.io/dustline-last-run/>

## Controls

- **W / Up:** accelerate
- **S / Down:** brake
- **A / Left** and **D / Right:** steer
- **Space:** handbrake / drift
- **Shift:** nitro boost
- **E:** turbo
- **B:** look behind (hold)
- **C:** change camera
- **F:** exit vehicle (pause)
- **H:** horn
- **Esc:** pause menu
- **Enter:** start or restart
- Touch controls are available below the game on mobile.

The game and its characters are original. It is not affiliated with or based
on any existing film or game franchise.
