# 3D Look · 第三方许可与源码

本项目原创代码、演示模型和示例使用 [MIT](LICENSE)。下列代码、库、构建产物及图标各自遵循其原许可。授权文本随发行文件嵌入，在「使用帮助」中展开「第三方组件及许可」可离线阅读。使用者可以按适用许可修改、重新构建和替换相关库，包括为调试这些修改而进行的逆向工程。

| 组件与源码 | 用途 | 许可文本 |
| --- | --- | --- |
| [three.js r184](https://github.com/mrdoob/three.js/tree/r184) | 三维图形和数学运算 | [MIT](licenses/Three.txt) |
| [fflate 0.8.2](https://github.com/101arrowz/fflate/tree/v0.8.2) | 本地压缩数据解码 | [MIT](licenses/fflate.txt) |
| [Lucide 0.563.0](https://github.com/lucide-icons/lucide/tree/0.563.0) | 工具栏图标，含 Feather 衍生图标 | [ISC 和 MIT](licenses/Lucide.txt) |
| [QuickLook.Plugin.StepViewer](https://github.com/Mostafa214/QuickLook.Plugin.StepViewer/tree/7e7143e2a04ee227af1a7a7796b5a67c5d213dd3/src/web) | SolidWorks 显示数据解析和 XML 读取 | [MIT · Mostafa Azimi](licenses/QuickLook-StepViewer.txt) |
| [occt-import-js 0.0.23](https://github.com/kovacsv/occt-import-js/tree/c2148e54b456b571238d35cac037d304053d64b2) | CAD 导入绑定和 WebAssembly 模块 | [LGPL 2.1](licenses/occt-import-js.txt) |
| [Open CASCADE Technology 7.6.1](https://github.com/Open-Cascade-SAS/OCCT/tree/d2abb6d844231cb8f29be6894440874a4700e4a5) | STEP、IGES 和 BREP 几何读取与网格化 | [LGPL 2.1](licenses/OCCT.txt) 和 [OCCT 例外](licenses/OCCT-Exception.txt) |
| [Microsoft.Web.WebView2 1.0.3650.58](https://www.nuget.org/packages/Microsoft.Web.WebView2/1.0.3650.58) | Windows 版静态加载器，浏览器运行时由系统提供 | [SDK 授权](licenses/WebView2.txt) 和 [附带声明](licenses/WebView2-Notice.txt) |

`src/vendor/solidworks.js` 基于上游 `loaders/solidworksLoader.js`，`src/vendor/xmlParser.js` 基于 `core/xmlParser.js`。保留了上游显示网格、配置、变换和外观解析，适配了只读流程、重复实例共享、空面记录、解析边界、缺失组件报告和二维图页。Copyright (c) 2026 Mostafa Azimi (Mostafa214)。

## 获取 CAD 内核对应源码并替换

发布包使用 npm 锁定的 `occt-import-js@0.0.23` 所带的原始 WASM。`tools/csp.mjs` 在构建时把其 Emscripten 加载器中两处动态生成函数的路径替换为闭包，以适配本地内容安全策略。该文件与改动按 LGPL 2.1 提供，WASM 二进制没有改动。

- [导入绑定、构建脚本和上游加载器源码](https://github.com/kovacsv/occt-import-js/archive/c2148e54b456b571238d35cac037d304053d64b2.zip)
- [与上游子模块版本对应的 OCCT 完整源码](https://github.com/Open-Cascade-SAS/OCCT/archive/d2abb6d844231cb8f29be6894440874a4700e4a5.zip)
- [原始 npm 包](https://registry.npmjs.org/occt-import-js/-/occt-import-js-0.0.23.tgz)
- [3D Look 应用源码、整合和重新打包脚本](https://github.com/Maverick-Xi/3D-Look)

解压前两个源码包，将 OCCT 的根目录内容放到导入绑定项目的 `occt/`，按其 README 使用 CMake 和 Emscripten 构建。上游 Windows 脚本为 `tools\setup_emscripten_win.bat` 与 `tools\build_wasm_win_release.bat`。也可以使用自己的兼容编译产物。加载器应保持 `occtimportjs` 工厂和读取接口，若自行修改绑定生成方式，可用 `-sDYNAMIC_EXECUTION=0` 构建，无需原版闭包替换。

在本项目根目录执行以下 PowerShell 命令。将路径换成包含 `occt-import-js.js` 和 `occt-import-js.wasm` 的目录。

```powershell
npm ci
$env:OCCT_DIST = 'D:\development\occt-import-js\dist'
npm run build
```

生成的 HTML 已包含替换后的内核。按 README 再运行相应平台的打包命令即可生成使用同一内核的 Windows 或 Android 程序。移除该环境变量后重新构建即可使用锁定的版本。

SOLIDWORKS 与 eDrawings 是其权利人的商标。3D Look 为独立项目，未随附这两个应用程序、它们的示例文件或商业 SDK。
