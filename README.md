# TopMark Studios: FlatReels + BlockReels

Two free Windows apps that turn a one-line idea into a finished video, ready to upload.

**Website:** [topmark-studios.github.io](https://topmark-studios.github.io)

| | |
|---|---|
| **FlatReels** | 2D paper-cutout cartoons with a narrator. Vertical (9:16) or landscape (16:9), 2–3 minutes. |
| **BlockReels** | 3D blocky-character Shorts with voiced characters. Vertical, 60–80 seconds. |

Type an idea and the app writes the script, records the voices, animates every scene, checks that nothing
passes through anything else, and renders an MP4. It also writes a title, description and tags. It never
posts anything for you.

## Download

1. Open **[Releases](../../releases/latest)** and download **TopMark-Studios.zip**.
2. Right-click it → **Extract All…** into a folder you'll keep, e.g. `Documents\TopMark`.
3. Double-click **Install.bat** and wait for "All done". It downloads about 1 GB: the free voice and the
   drawing tools. If Windows says "Windows protected your PC", click **More info → Run anyway**.
4. Open **FlatReels** or **BlockReels** from your desktop.

## You need

- Windows 10 or 11. Node.js is installed for you if it's missing.
- **No AI key needed.** Scripts are written by **TopMark AI**, with a free daily allowance (about 5–8 videos a day).
  For no daily limit, add your own free Gemini key from [aistudio.google.com](https://aistudio.google.com) under
  **Settings → AI & drawing**. It stays on your PC.
- Videos are drawn on your own PC by default, which can be slow. **Optional, and much faster:** connect your free GitHub
  account in **Settings → AI & voices → GitHub** and your videos are drawn on GitHub's computers instead. A free account
  gets about 2,000 minutes a month. The app makes a private project in your account for this and walks you through each step.

## Privacy

Everything runs on your PC. Only the script prompt is sent to the AI (TopMark AI, or the service whose key you add). Your keys never leave your
computer. If you connect GitHub, each video's script and soundtrack are sent to **your own private** GitHub project
to be drawn, and the finished video comes back to your PC.

## License

FlatReels and BlockReels are **free for your own personal use**, under the [TopMark Studios Personal Use License](LICENSE.txt):

- ✅ Download, run and change them for yourself. The videos you make are yours to publish.
- ❌ Don't share, sell or publish the code (changed or not), or offer it as a product or service.
- ❌ Don't rename or rebrand them. "FlatReels", "BlockReels" and "TopMark Studios" stay as they are.
- 📣 If you show or talk about the apps or their code, credit **TopMark Studios**.

## Credits

- Voices: [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) (Apache-2.0) via [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx).
- 3D: [three.js](https://threejs.org) (MIT). Font: [Montserrat](https://fonts.google.com/specimen/Montserrat) (SIL OFL).
- Video encoding: FFmpeg via [ffmpeg-static](https://github.com/eugeneware/ffmpeg-static).

© TopMark Studios
