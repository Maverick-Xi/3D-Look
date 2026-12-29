# 3D-Look

[简体中文](README.md) · **English**

3D Look is a lightweight, offline viewer for SOLIDWORKS and STEP files. Drag a model into the window to inspect its parts, cut a section, or see how an assembly fits together. Files stay on your device. You can use the viewer without a SOLIDWORKS installation, an account, or a local server.

The interface is in Simplified Chinese. The [controls guide](#controls) pairs the on-screen labels with their English meanings.

## Download v1.0.0

Choose **one** file for your device. Each download includes the viewer, CAD engine, and sample assembly.

| Download | Size | How to run |
| --- | ---: | --- |
| [Windows x64](https://github.com/Maverick-Xi/3D-Look/releases/download/v1.0.0/3D-Look.exe) | 4.71 MiB | Run the portable EXE on Windows 10 or 11 with a recent Microsoft Edge WebView2 Runtime. |
| [Standalone HTML](https://github.com/Maverick-Xi/3D-Look/releases/download/v1.0.0/3D-Look.html) | 5.32 MiB | Save the file locally with the `.html` extension. Open it in a recent version of Edge or Chrome, even when offline. |
| [Android preview](https://github.com/Maverick-Xi/3D-Look/releases/download/v1.0.0/3D-Look-preview.apk) | 3.62 MiB | Android 8 or later with an up-to-date system WebView supporting WebGL 2 and WebAssembly. Tested on an Android 15 emulator. |

The Windows EXE is unsigned. The Android preview uses a development signing key and has yet to be tested on physical phones. See the [release notes](https://github.com/Maverick-Xi/3D-Look/releases/tag/v1.0.0) and [SHA-256 checksums](https://github.com/Maverick-Xi/3D-Look/releases/download/v1.0.0/SHA256SUMS.txt) for the three downloads. The files are also available in [dist](dist/).

![3D Look showing the built-in planetary gearbox, component tree, and inspection tools](docs/desktop.png)

## First look

1. Open the viewer. The built-in planetary gearbox has 81 components. Select **爆炸** (Explode) on the bottom toolbar and move the slider to separate the parts.
2. Press `Esc` or tap **×** to return to the assembled view. Select **剖切** (Section) and choose X, Y, or Z to inspect the interior.
3. Select **打开模型** (Open model) at the top left, or **打开** (Open) on a phone. Try your own model or the [three-part flange bearing STEP sample](https://github.com/Maverick-Xi/3D-Look/releases/download/v1.0.0/flange.step).
4. To inspect a SOLIDWORKS assembly with external references, select the `.sldasm` file and its matching `.sldprt` files together. On Windows, the viewer also looks for matching part names in the assembly's local folder.

## Supported files

| Format | Preview | Limitations |
| --- | --- | --- |
| SOLIDWORKS part `.sldprt` | Saved display mesh and available appearance data | If the file has no usable mesh, the viewer tries its embedded 2D thumbnail. |
| SOLIDWORKS assembly `.sldasm` | Saved meshes, component hierarchy, instance placements, and visibility where available | Missing display data or references can result in a partial assembly. Select the warning or the file name to inspect missing items. |
| SOLIDWORKS drawing `.slddrw` | Embedded 2D sheet images with page controls, pan, and zoom | Image resolution and sheet count depend on what was saved. Vector drawing reconstruction is unavailable. |
| STEP `.stp` `.step` `.p21` | Surfaces, solids, and embedded assemblies, converted to millimetres | Tested with AP203, AP214, and AP242 samples. Export the entire assembly and its geometry into one file. |
| IGES `.igs` `.iges` and BREP `.brep` `.brp` | Solids and surfaces that can be triangulated | Wire-only geometry, points, or external references may be omitted. |
| STL `.stl` and OBJ `.obj` | Binary or ASCII STL and basic OBJ faces | Units are assumed to be millimetres. External materials and textures are ignored. |
| glTF Binary `.glb` | Embedded, uncompressed GLB 2.0 static triangle meshes and base colours | Draco, Meshopt, skinning, and animations are unsupported. |

**SOLIDWORKS compatibility.** The viewer reads display data stored in the file. It cannot rebuild features, solve mates, or switch configurations. If a saved view is incomplete, export a self-contained STEP file from the original CAD application. The Windows version also offers a shortcut to eDrawings when a local installation is detected.

**Measurement accuracy.** Bounding boxes, section fills, and point-to-point distances are estimates based on the displayed mesh. Tessellation, open surfaces, and assumed units can affect the results. Verify manufacturing and inspection dimensions in the original CAD model.

## Controls

| Action | Mouse and keyboard | Touch |
| --- | --- | --- |
| Rotate · 旋转 | Drag with the left mouse button | Drag with one finger |
| Pan · 平移 | Drag with the right or middle button | Move two fingers together |
| Zoom | Scroll the wheel | Pinch or spread two fingers |
| Select and focus | Click to select, double-click to focus, or press `F` | Tap to select, double-tap to focus |
| Standard views · 标准视图 | Click the view cube or press `1` through `7` | Tap the cube or the view menu |
| Hide · 隐藏 / Isolate · 隔离 | Use the model tree or press `H` / `I` | Tap a part or open the model tree at the top left |
| Show all · 显示全部 | Select **显示全部** | Tap **显示全部** |
| Section · 剖切 / Explode · 爆炸 / Measure · 测距 | Press `S` / `X` / `M`. Press `Esc` to exit. | Choose a tool on the bottom bar. Tap **×** to exit. |
| Reset · 复位 | Press `Home` | Tap **复位** |
| Save a PNG · 保存截图 / Export GLB · 导出轻量 GLB | Press `P` for a screenshot or use the top-left file menu | Open **…** at the top right |

Exploded views support radial separation and the X, Y, and Z axes. GLB export preserves visible meshes, colours, and the current component positions, including exploded positions. Section cuts and measurement overlays stay in the viewer. A PNG captures the model view without the interface.

<details>
<summary>Exploded view and Android preview</summary>

![Gearbox components separated along the Z axis](docs/exploded.png)

<img src="docs/android.png" alt="AP242 flange bearing on an Android 15 emulator in airplane mode" width="300">

</details>

## Offline use and large models

- The viewer reads files locally. It stores display preferences on your device. Your browser or system may separately manage its runtime updates and cache.
- For large STEP files, choose **显示设置 → 预览质量 → 快速** (Settings → Preview quality → Fast) before opening the model. Reload an open model to apply a new tessellation setting. Changing quality cannot recover detail missing from an existing mesh.
- To view an assembly on a phone, hide unnecessary parts on the desktop and export a GLB. This lets the phone skip the CAD tessellation step. The resulting file size depends on the model.
- In a local test of 1,115 SOLIDWORKS sample files, 1,080 yielded 3D meshes, including one partially resolved assembly. The other 35 yielded only embedded 2D images, including 20 drawings. This records what the reader could load. Geometric fidelity was not verified for every sample.

Further reading in Chinese includes [mobile architecture](docs/MOBILE.md), [test coverage](docs/VALIDATION.md), and [third-party components and source links](THIRD_PARTY.md).

## Build from source

Use a recent Node.js and npm installation. The project was tested with Node.js 26. Initial dependency installation requires internet access or a populated package cache. The finished viewer runs offline.

```sh
npm ci
npm run build
npm test
npm run test:ui
```

The build creates `dist/3D-Look.html` and the embedded resources for Windows. UI tests use an installed Microsoft Edge browser by default. Set `BROWSER_CHANNEL=chrome` to use Chrome.

**Windows.** Install Visual Studio C++ desktop build tools, the Windows SDK, and Windows PowerShell. Run `npm run build:win` after the web build. The script downloads and checks the pinned WebView2 SDK. To reuse an offline copy, set `WEBVIEW2_SDK` to the root of the extracted NuGet package.

**Android.** On Windows, install JDK 21, Android SDK Platform 35, and Build-Tools 35.0.0. Set `JAVA_HOME` and `ANDROID_HOME`, then run `npm run build:android` after the web build. The script generates a local development key under `build/` and signs the preview APK. Keep that key private.

After building all three variants, run `npm run checksums` to refresh `dist/SHA256SUMS.txt`.

## License

Original code and examples are available under the [MIT License](LICENSE). Third-party components retain their own licenses. See [THIRD_PARTY.md](THIRD_PARTY.md) and the [license texts](licenses/).
