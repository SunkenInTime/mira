# Mira Vale

[Open Studio](https://mira.daracloud.uk/) · [Watch the live reel](https://mira.daracloud.uk/?view=reel) · [Rotate the stills](https://mira.daracloud.uk/turn)

Mira is a real-time character study built with JavaScript and WebGPU. The browser generates the figure, moves the hair and shades the skin, eyes and flight suit. The seven shots of the reel run on the same rig as Studio. Pause anywhere, move the light, then choose **Explore** to take control of that frame.

[![Mira in the Pilot suit](cut/ready.webp)](https://mira.daracloud.uk/)

## Try it

- Drag the background to orbit. Scroll or pinch to zoom. Double-click on a detail to move closer.
- Try the [iris shot](https://mira.daracloud.uk/?view=reel&shot=iris) and drag **Light** across it. **Copy frame** shares the view.
- Press **G** for a gust or **W** for a wink in Studio. Brush a lock of hair with the pointer.
- Choose [Runway](https://mira.daracloud.uk/?view=walk) to inspect a step. **Space** pauses and **H** hides the controls.
- Press **Q** for the reel. Press **Esc** to return to Studio.

Use a WebGPU browser with graphics acceleration. The [turntable](https://mira.daracloud.uk/turn) works without WebGPU and loads nearby angles as you drag.

## Run locally

Use Node.js 24 to build the static site. No packages or model downloads are required. Serve the resulting `dist` folder at the root of a local web server. For example, with Python 3 installed, run the following commands in the repository root.

```sh
node build/pages.mjs
python -m http.server 8000 --bind 127.0.0.1 --directory dist
```

Open `http://localhost:8000/`. WebGPU requires a secure context on other hosts. Run the build again after editing the sources. Cloudflare Pages builds `main` with `node build/pages.mjs` and serves `dist`.

## Where to look

| Files | Role |
| --- | --- |
| `cut/sculpt.js`, `cut/pilot.js`, `cut/pressure.js` | Geometry generation in a worker, in centimetres |
| `cut/gpu.js`, `cut/stage.wgsl` | Rendering passes, skinning, lighting and materials |
| `cut/motion.js`, `cut/soma.js`, `cut/gestures.js` | Body rig, baked motion curves and contact targets |
| `cut/hair.js`, `cut/touch.js`, `cut/presence.js` | Guide strands, interaction and facial responses |
| `cut/showcase.js`, `cut/cues.js` | The live camera edit, expressions and air movement |
| `cut/console.js`, `cut/index.html`, `cut/style.css` | Studio controls and navigation |
| `build/turn.html`, `build/turn/` | Canvas turntable and renders of Mira |

The facial colour texture was generated for this fictional character. The mesh, hair, iris and suit are procedural. Some transitions and steps were fitted offline with [NVIDIA MotionBricks SOMA](https://huggingface.co/nvidia/MotionBricks). The repository contains the fitted motion data. The Barlow fonts are distributed under the [SIL Open Font License](cut/Barlow-OFL.txt).

## Checks

```sh
node build/verify.mjs --cut
node build/stride.mjs
node build/gestures.mjs
node build/expression.mjs
node build/cues.mjs
node build/showcase.mjs
```
