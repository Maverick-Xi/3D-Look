# 3D-Look

**简体中文** · [English](README.en.md)

把零件或装配体拖进窗口，就能在本机旋转、剖切、拆开查看。3D Look 是一款中文离线 CAD 预览工具，面向 SOLIDWORKS 和 STEP 文件。无需账号、本地服务器或安装 SOLIDWORKS，也不会写回源模型。

## 下载 v1.0.0

[查看首版发布说明](https://github.com/Maverick-Xi/3D-Look/releases/tag/v1.0.0) · [下载 SHA-256 校验清单](https://github.com/Maverick-Xi/3D-Look/releases/download/v1.0.0/SHA256SUMS.txt)

| 版本 | 大小 | 使用方式 |
| --- | ---: | --- |
| [Windows x64 免安装版](https://github.com/Maverick-Xi/3D-Look/releases/download/v1.0.0/3D-Look.exe) | 4.71 MiB | 推荐用于 Windows 10 / 11，双击 EXE。需要系统已有较新的 WebView2 运行时 |
| [离线单文件 HTML](https://github.com/Maverick-Xi/3D-Look/releases/download/v1.0.0/3D-Look.html) | 5.32 MiB | 下载到本地，使用新版 Edge 或 Chrome 打开。可单独复制到离线电脑 |
| [Android 预览版 APK](https://github.com/Maverick-Xi/3D-Look/releases/download/v1.0.0/3D-Look-preview.apk) | 3.62 MiB | Android 8 及以上，需要支持 WebGL 2 和 WebAssembly 的新版系统 WebView。测试签名，已在 Android 15 模拟器验证 |

**第一次打开**会显示一个自带的 81 件行星减速器，试试底部的「爆炸」和「剖切」。点击左上角「打开模型」切换到自己的文件，也可以下载 [三零件法兰轴承 STEP 示例](https://github.com/Maverick-Xi/3D-Look/releases/download/v1.0.0/flange.step) 试用。只需下载对应平台的一个文件。

如需从 [dist 目录](dist/) 直接下载，请点开文件并选择 **Download raw file**。HTML 版请保留 `.html` 扩展名。Windows 程序未做代码签名，Android 预览版尚未在实体手机上测试。

![Windows 与桌面浏览器的实际查看界面，示例模型为行星减速器](docs/desktop.png)

## 能打开哪些文件

| 格式 | 能看到的内容 | 使用建议 |
| --- | --- | --- |
| `.sldprt` | 保存时的零件三角网格及可读外观 | 缺少三维显示数据时尝试显示文件内嵌缩略图 |
| `.sldasm` | 保存的装配网格、可读层级、实例位置与显示状态 | 优先使用内嵌数据。缺件时同时选择装配体和配套的 `.sldprt` |
| `.slddrw` | 内嵌二维图页，可翻页、平移和缩放 | 清晰度和可见页数取决于源文件，没有矢量尺寸或工程图重建 |
| `.stp` `.step` `.p21` | 本地解析曲面、实体和内嵌装配，统一换算到毫米 | 已测试 AP203、AP214、AP242 样例。跨软件交换时建议把装配和几何保存到同一个文件 |
| `.igs` `.iges` `.brep` `.brp` | 可网格化的实体和曲面 | 纯线条、点或外部引用可能无法显示 |
| `.stl` `.obj` `.glb` | 二进制或文本 STL、OBJ 基础面片、GLB 2.0 内嵌静态三角网格和底色 | STL、OBJ 默认毫米，不读取外部材质或贴图。GLB 暂不支持 Draco、Meshopt、骨骼与动画 |

**SolidWorks 兼容边界**　原生文件采用已保存的显示数据，无法重建特征树、配合或切换配置。版本、保存设置、轻量化状态和丢失引用都会影响结果。出现缺失提示时，点击顶部文件名查看详情。Windows 版还会按文件名查找装配体同一目录下的本地零件。若预览不完整，可在安装了 eDrawings 的 Windows 电脑上用菜单继续查看，或从源软件导出包含完整几何的 STEP。

**尺寸仅供参考**　包围盒、剖切填充和两点测距均来自三角网格。曲面离散误差、开放曲面和单位假设都会影响读数。请用原始 CAD 模型核验加工和检测尺寸。

## 浏览操作

| 操作 | 鼠标与键盘 | 触屏 |
| --- | --- | --- |
| 旋转、平移、缩放 | 左键拖动、右键或中键拖动、滚轮 | 单指拖动、双指平移、双指捏合 |
| 选中、聚焦 | 单击、双击或按 `F` | 点按、双击 |
| 切换方向 | 点击右上角方位立方体，或按 `1–7` | 点方位立方体或「标准视图」 |
| 隐藏、隔离、恢复 | 结构树的眼睛、`H`、`I`、「显示全部」 | 从左上角展开结构树或直接点选部件 |
| 剖切、爆炸、测距 | `S`、`X`、`M`，按 `Esc` 退出 | 底部工具栏，点 × 退出 |
| 复位 | `Home` | 底部「复位」 |
| 截图、导出 | `P` 或左上角文件菜单 | 右上角「…」 |

爆炸视图支持径向和 X、Y、Z 方向。GLB 导出保留可见部件的网格、颜色和当前爆炸位置。剖切和测量标记只在查看器内显示。PNG 截图仅包含模型视图。

<details>
<summary>查看爆炸视图和 Android 运行截图</summary>

![按 Z 轴展开的减速器](docs/exploded.png)

<img src="docs/android.png" alt="Android 15 飞行模式下打开 AP242 法兰轴承" width="300">

</details>

## 离线与性能

- 解析器、图标、示例和 CAD 内核均在发行文件内。查看器不上传模型，也不需要启动网络服务。界面偏好保存在本机，宿主浏览器或系统可能另外管理缓存和运行时更新。
- 大型 STEP 可先将「显示设置 → 预览质量」调到「快速」再打开。更改曲面细分精度后需重新读取。已有三角网格的文件无法通过此设置补回未保存的细节。
- 在电脑上隐藏不需要的组件，再导出 GLB 给手机，可省去手机端的曲面网格化。GLB 的实际大小随模型而变。
- [移动端与架构说明](docs/MOBILE.md) · [测试范围和限制](docs/VALIDATION.md) · [第三方组件与内核源码](THIRD_PARTY.md)

## 从源码构建

开发环境需要较新的 Node.js 和 npm，项目使用 Node.js 26 测试。开发时首次获取依赖需要网络或本地包缓存。用户运行成品时可以断网。

```sh
npm ci
npm run build
npm test
npm run test:ui
```

`npm run build` 会生成 `dist/3D-Look.html` 和 Windows 内嵌资源。界面测试默认使用已安装的 Microsoft Edge，可将 `BROWSER_CHANNEL` 设为 `chrome`。

**Windows** 需要 Visual Studio C++ 桌面生成工具、Windows SDK 和 Windows PowerShell。运行 `npm run build:win`。脚本自动获取并核对指定版本的 WebView2 SDK。也可设置 `WEBVIEW2_SDK` 指向已解压的 NuGet 包根目录，离线重复构建。

**Android** 需要 JDK 21、Android SDK Platform 35 和 Build-Tools 35.0.0。配置 `JAVA_HOME` 与 `ANDROID_HOME` 后运行 `npm run build:android`。脚本使用本机生成的开发证书为预览包签名，证书只在 `build/` 中保存。构建全部版本后运行 `npm run checksums` 更新校验文件。

项目原创代码和示例按 [MIT 许可](LICENSE) 提供。第三方库保留各自的许可，详见 [THIRD_PARTY.md](THIRD_PARTY.md)。
