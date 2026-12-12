# drawing program wow

dp-wow is a browser and desktop drawing app with GIF animation, themes, and a local drawing library. The desktop app embeds the browser UI in a native window using WKWebView on macOS, WebKitGTK on Linux, and WebView2 on Windows.

[Open dp-wow](https://pixel-desk-studio.surprisingspruce64.chatgpt.site/)

Click the eyedropper or press **I** to pick a screen color. Hold **Shift** to set the secondary color. The web app uses the browser's EyeDropper API when available. The desktop app uses the system picker, which on Linux requires a desktop portal that supports color picking. The canvas eyedropper remains available on all platforms.

Click the active palette’s name to switch palettes. **New palette** creates a numbered custom palette immediately. Use its pencil to rename it inline or its **×** to delete it. The primary and secondary swatches and the **+** button share a picker with a hue ring, a saturation and value triangle, a hex field, and History and Canvas swatches. Adding a color while a built-in palette is active creates a custom copy. **History** lists recent unique colors. **Canvas** lists the dominant colors of the active frame, merging near matches in Oklab and using the previous palette’s swatch count as its limit.

Choose **Night Garden** in **Themes** for a tiled floral background across the interface. Use **Background image** to pair it with another preset or upload your own wallpaper. In **Custom CSS**, `.desk { background-size: 320px; }` changes the tile size.

## Self-hosting

Serve the contents of `dist/` with any static web server. Keep the directory structure intact so that the app can load its bundled fonts, icons, and desktop downloads. The web app needs no build step, backend, or account. Drawings and themes are stored in each browser. The optional Google Fonts browser fetches previews and imported fonts from Google.

- [`dist/mark.png`](dist/mark.png) is the app logo.
- [`dist/wordmark.png`](dist/wordmark.png) is the name graphic.
- [`dist/icons.png`](dist/icons.png) is the default interface sprite sheet. It has eight columns and six rows in the order shown under **Themes → Icon layout**. A replacement can use any image resolution with the same grid. The download button exports the original image at its original resolution.

## Nix

The flake provides the desktop package and the development shell on x86-64 and ARM64 Linux and macOS.

```sh
nix build      # Build the native app into ./result
nix run        # Launch the native app
nix develop    # Enter the development shell
```

On macOS the package also includes `result/Applications/drawing program wow.app`. If your Nix installation requires explicit opt-in for flakes, add `--extra-experimental-features 'nix-command flakes'` before the subcommand.

## Development

The web UI lives in `dist/` and is served directly. From the development shell, serve it at `http://127.0.0.1:3000`.

```sh
python3 -m http.server 3000 --bind 127.0.0.1 --directory dist
```

After editing the UI, stage its files again before running the native app from source.

```sh
bash desktop/stage-ui.sh
(cd desktop && CGO_ENABLED=0 go run .)
```

From the Linux development shell, `bash desktop/build.sh` builds the macOS and Windows ZIPs and the Debian package under `dist/downloads/`. The packaging script uses Python with Pillow for nearest-neighbor icon scaling.
