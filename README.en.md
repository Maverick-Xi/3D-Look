# 3D-Look

[简体中文](README.md) · **English**

3D Look is a lightweight, offline viewer for SOLIDWORKS and STEP files. Drag a model into the window to inspect its parts, cut a section, or see how an assembly fits together. Files stay on your device. You can use the viewer without a SOLIDWORKS installation, an account, or a local server.

## What changed in v1.1.2

Choose **Support the author** to open the [3D Look repository on GitHub](https://github.com/Maverick-Xi/3D-Look). On desktop, click the arrow beside **Open model**. On a phone, tap **…** in the top right. The link is the last item in the menu.

Only this action opens GitHub. Visiting the site requires an internet connection. Viewing models still works offline. The link contains no model data, file names, or local paths.

## Download v1.1.2

Choose **one** file for your device. Each download includes the viewer, CAD engine, and sample assembly.

| Download | Size | How to run |
| --- | ---: | --- |
| [Windows x64](https://github.com/Maverick-Xi/3D-Look/releases/download/v1.1.2/3D-Look.exe) | 4.76 MiB | Run the portable EXE on Windows 10 or 11 with a recent Microsoft Edge WebView2 Runtime. |
| [Standalone HTML](https://github.com/Maverick-Xi/3D-Look/releases/download/v1.1.2/3D-Look.html) | 5.37 MiB | Save the file locally with the `.html` extension. Open it in a recent version of Edge or Chrome, even when offline. |
| [Android preview](https://github.com/Maverick-Xi/3D-Look/releases/download/v1.1.2/3D-Look-preview.apk) | 3.64 MiB | Android 8 or later with an up-to-date system WebView supporting WebGL 2 and WebAssembly. Tested on an Android 15 emulator. |

The Windows EXE is unsigned. The Android preview uses a development signing key and has yet to be tested on physical phones. See the [release notes](https://github.com/Maverick-Xi/3D-Look/releases/tag/v1.1.2) and [SHA-256 checksums](https://github.com/Maverick-Xi/3D-Look/releases/download/v1.1.2/SHA256SUMS.txt) for the three downloads. The files are also available in [dist](dist/).

![3D Look showing the built-in planetary gearbox, component tree, and inspection tools](docs/desktop-en.png)

## First look

1. Open the viewer. The built-in planetary gearbox has 81 components. Select **Explode** on the bottom toolbar and move the slider to separate the parts.
2. Press `Esc` or tap **×** to return to the assembled view. Select **Section** and choose X, Y, or Z to inspect the interior.
3. Select **Open model** at the top left, or **Open** on a phone. Try your own model or the [three-part flange bearing STEP sample](https://github.com/Maverick-Xi/3D-Look/releases/download/v1.1.2/flange.step).
4. To inspect a SOLIDWORKS assembly with external references, select the `.sldasm` file and its matching `.sldprt` files together. On Windows, the viewer also looks for matching part names in the assembly's local folder.
5. Use **EN** or **中文** at the top right to switch languages. Your view, selection, active tools, and imported file names stay intact. You can also choose **Settings → Language**.

## Supported files

| Format | Preview | Limitations |
| --- | --- | --- |
| SOLIDWORKS part `.sldprt` | Saved display mesh and available appearance data | If the file has no usable mesh, the viewer tries its embedded 2D thumbnail. |
| SOLIDWORKS assembly `.sldasm` | Saved meshes, component hierarchy, instance placements, colours, and visibility where available | Missing display data or references can result in a partial assembly. Select the warning or the file name to inspect missing items. |
| SOLIDWORKS drawing `.slddrw` | Embedded 2D sheet images with page controls, pan, and zoom | Image resolution and sheet count depend on what was saved. Vector drawing reconstruction is unavailable. |
| STEP `.stp` `.step` `.p21` | Surfaces, solids, and embedded assemblies, converted to millimetres | Tested with AP203, AP214, and AP242 samples. Export the entire assembly and its geometry into one file. |
| IGES `.igs` `.iges` and BREP `.brep` `.brp` | Solids and surfaces that can be triangulated | Wire-only geometry, points, or external references may be omitted. |
| STL `.stl` and OBJ `.obj` | Binary or ASCII STL and basic OBJ faces | Units are assumed to be millimetres. External materials and textures are ignored. |
| glTF Binary `.glb` | Embedded, uncompressed GLB 2.0 static triangle meshes and base colours | Draco, Meshopt, skinning, and animations are unsupported. |

**SOLIDWORKS compatibility.** The viewer reads display data stored in the file. It cannot rebuild features, solve mates, or switch configurations. If a saved view is incomplete, export a self-contained STEP file from the original CAD application. The Windows version also offers a shortcut to eDrawings when a local installation is detected.

**Measurement accuracy.** Bounding boxes, section fills, and point-to-point distances are estimates based on the displayed mesh. Tessellation, open surfaces, and assumed units can affect the results. Verify manufacturing and inspection dimensions in the original CAD model.

### Checking colours and fine details

Select the file name to inspect the colour source. When both options are available, switch between **Appearance** and **Part base**. PNG and GLB exports follow your choice. Balanced and Fine increase rendering resolution once you stop zooming. See the [zoom comparison and measurements](docs/VALIDATION.md).

For assemblies, 3D Look preserves the saved configuration geometry and instance colours. Selecting the matching parts can fill in missing appearance data. Parts without a readable colour use a default shade. **Part base** hides overrides only where the file provides a base colour. Reopening the file restores **Appearance**. Textures, decals, complex materials, and other display states may look different in SOLIDWORKS.

For smoother holes, select **Settings → Quality → Fine** and reload the STEP file. Native SOLIDWORKS files use their saved display meshes. Higher rendering resolution smooths their edges, but the file limits the available geometry. If you need finer curves, try exporting a STEP file from the original application.

## Controls

The default preset follows SOLIDWORKS conventions for the [middle mouse button](https://help.solidworks.com/2025/english/SolidWorks/sldworks/r_Middle_Mouse_Button.htm) and [reference axes](https://help.solidworks.com/2025/English/SOLIDWORKS/sldworks/r_reference_triad.htm). The table covers the controls available in 3D Look.

| Action | How to use it |
| --- | --- |
| Select parts | Left-click. `Ctrl`-click to add or remove parts. Double-click to focus. Right-click for actions. |
| Box selection | Drag left to right to enclose whole parts in a blue window. Drag right to left to select any part crossing the dashed green window. Hold `Ctrl` to toggle the results. |
| Rotate or pan | Drag the middle button to rotate. Hold `Ctrl` while dragging it to pan. Right-drag also pans. |
| Set a pivot or fit | Middle-click the surface to mark a rotation centre in orange. Middle-click empty space to clear it. Double middle-click or press `F` to fit the visible model. |
| Zoom | Scroll down to zoom in at the pointer. Reverse this in Settings. `Shift` and a vertical middle drag zoom continuously. `Z` zooms out and `Shift + Z` zooms in. |
| Standard views | Press `Space` for the view menu. `Ctrl + 1–7` selects Front, Back, Left, Right, Top, Bottom and Isometric in that order. Plain `1–7` also work. |
| Normal to | Click a face, then press `Ctrl + 8` or `8`. Press again to flip. The viewer uses the picked triangle normal, so curved surfaces depend on mesh detail. |
| Adjust the view | Arrow keys rotate by 15°. Hold `Shift` for 90° or `Ctrl` to pan. Hold `Alt` and drag the middle button or use the left and right arrows to roll. |
| Reference axes | Click X, Y or Z at the lower left to look along that axis. Click again to flip. Hold `Shift` to turn 90° or `Alt` to turn 15°. Add `Ctrl` to reverse. |
| Hide, show, isolate | Hover over the model and press `Tab` to hide the part or `Shift + Tab` to reveal a hidden part beneath the pointer. `H` toggles visibility for the selection. `I` enters or exits isolation. |
| Inspect and reset | `S` for Section, `X` for Explode, `M` for Measure. Press `Esc` to exit a tool or clear the selection, `Home` to reset, and `?` for help. |
| Open and export | `Ctrl + O` opens a file. `P` saves a PNG. Select the file name or use the file menu to export a GLB. |

Some browsers reserve `Ctrl` and a number for switching tabs. Use the number alone or open **Views**. With a trackpad or one mouse button, choose **Rotate** or **Pan** on the bottom toolbar and drag. Choose **Select** to switch back to box selection.

**Classic** restores the v1.0 controls. Left-drag rotates, right or middle drag pans, scrolling up zooms in, and `F` focuses the selected parts first. Changing the mouse preset resets the wheel direction to that preset’s default. You can override it separately. The viewer saves your language, mouse preset and wheel direction locally.

**Touch** uses one finger to rotate and two to pan or pinch. Tap to select and double-tap to focus. Tap the cube to align the view or **…** for settings and export. A single finger pans embedded drawing sheets.

Exploded views support radial separation and the X, Y, and Z axes. GLB export preserves visible meshes, colours, and the current component positions, including exploded positions. Section cuts and measurement overlays stay in the viewer. A PNG captures the model view without the interface.

<details>
<summary>Exploded view and Android preview</summary>

![Gearbox components separated along the Z axis](docs/exploded-en.png)

<img src="docs/android-en.png" alt="AP242 flange bearing on an Android 15 emulator in airplane mode" width="300">

</details>

## Offline use and large models

- The viewer reads files locally. It stores display preferences on your device. Your browser or system may separately manage its runtime updates and cache.
- For large STEP files, choose **Settings → Quality → Fast** before opening the model. Reload an open model to apply a new tessellation setting. Changing quality cannot recover detail missing from an existing mesh.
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
npm run test:lighting
```

The build creates `dist/3D-Look.html` and the embedded resources for Windows. UI tests use an installed Microsoft Edge browser by default. Set `BROWSER_CHANNEL=chrome` to use Chrome.

**Windows.** Install Visual Studio C++ desktop build tools, the Windows SDK, and Windows PowerShell. Run `npm run build:win` after the web build. The script downloads and checks the pinned WebView2 SDK. To reuse an offline copy, set `WEBVIEW2_SDK` to the root of the extracted NuGet package.

**Android.** On Windows, install JDK 21, Android SDK Platform 35, and Build-Tools 35.0.0. Set `JAVA_HOME` and `ANDROID_HOME`, then run `npm run build:android` after the web build. The script generates a local development key under `build/` and signs the preview APK. Keep that key private.

After building all three variants, run `npm run checksums` to refresh `dist/SHA256SUMS.txt`.

## License

Original code and examples are available under the [MIT License](LICENSE). Third-party components retain their own licenses. See [THIRD_PARTY.md](THIRD_PARTY.md) and the [license texts](licenses/).
