# 3D-Look

**简体中文** · [English](README.en.md)

把零件或装配体拖进窗口，就能在本机旋转、剖切、拆开查看。3D Look 是一款支持简体中文与英文的离线 CAD 预览工具，面向 SOLIDWORKS 和 STEP 文件。无需账号、本地服务器或安装 SOLIDWORKS，也不会写回源模型。

## v1.1.1 更新

- **恢复更多 SOLIDWORKS 配色**。读取 SLDPRT 保存的面色和实体色，保留 SLDASM 中各实例单独指定的颜色。修复部分装配体单独打开时整片灰色、重复零件互相串色和深色面变黑的问题。
- **核对颜色来源**。点击顶部文件名，查看有颜色记录的零件或实体数量。如果文件同时提供底色和不同的外观，可在「保存的外观」和「零件底色」间切换。截图和 GLB 会使用当前配色。
- **放大看得更清楚**。均衡和精细模式在放大停稳后自动提高渲染分辨率，减少孔口和台阶处的阴影锯齿。STEP、IGES 和 BREP 的圆弧细分也更密。查看[同一个孔的放大对比和测试数据](docs/VALIDATION.md)。

## 下载 v1.1.1

[查看 v1.1.1 发布说明](https://github.com/Maverick-Xi/3D-Look/releases/tag/v1.1.1) · [下载 SHA-256 校验清单](https://github.com/Maverick-Xi/3D-Look/releases/download/v1.1.1/SHA256SUMS.txt)

| 版本 | 大小 | 使用方式 |
| --- | ---: | --- |
| [Windows x64 免安装版](https://github.com/Maverick-Xi/3D-Look/releases/download/v1.1.1/3D-Look.exe) | 4.76 MiB | 推荐用于 Windows 10 / 11，双击 EXE。需要系统已有较新的 WebView2 运行时 |
| [离线单文件 HTML](https://github.com/Maverick-Xi/3D-Look/releases/download/v1.1.1/3D-Look.html) | 5.37 MiB | 下载到本地，使用新版 Edge 或 Chrome 打开。可单独复制到离线电脑 |
| [Android 预览版 APK](https://github.com/Maverick-Xi/3D-Look/releases/download/v1.1.1/3D-Look-preview.apk) | 3.64 MiB | Android 8 及以上，需要支持 WebGL 2 和 WebAssembly 的新版系统 WebView。测试签名，已在 Android 15 模拟器验证 |

**第一次打开**会显示一个自带的 81 件行星减速器，试试底部的「爆炸」和「剖切」。点击左上角「打开模型」切换到自己的文件，也可以下载 [三零件法兰轴承 STEP 示例](https://github.com/Maverick-Xi/3D-Look/releases/download/v1.1.1/flange.step) 试用。只需下载对应平台的一个文件。

如需从 [dist 目录](dist/) 直接下载，请点开文件并选择 **Download raw file**。HTML 版请保留 `.html` 扩展名。Windows 程序未做代码签名，Android 预览版尚未在实体手机上测试。

![Windows 与桌面浏览器的实际查看界面，示例模型为行星减速器](docs/desktop.png)

## 能打开哪些文件

| 格式 | 能看到的内容 | 使用建议 |
| --- | --- | --- |
| `.sldprt` | 保存时的零件三角网格及可读外观 | 缺少三维显示数据时尝试显示文件内嵌缩略图 |
| `.sldasm` | 保存的装配网格、可读层级、实例位置、单独配色与显示状态 | 优先使用内嵌数据。缺件时同时选择装配体和配套的 `.sldprt` |
| `.slddrw` | 内嵌二维图页，可翻页、平移和缩放 | 清晰度和可见页数取决于源文件，没有矢量尺寸或工程图重建 |
| `.stp` `.step` `.p21` | 本地解析曲面、实体和内嵌装配，统一换算到毫米 | 已测试 AP203、AP214、AP242 样例。跨软件交换时建议把装配和几何保存到同一个文件 |
| `.igs` `.iges` `.brep` `.brp` | 可网格化的实体和曲面 | 纯线条、点或外部引用可能无法显示 |
| `.stl` `.obj` `.glb` | 二进制或文本 STL、OBJ 基础面片、GLB 2.0 内嵌静态三角网格和底色 | STL、OBJ 默认毫米，不读取外部材质或贴图。GLB 暂不支持 Draco、Meshopt、骨骼与动画 |

**SolidWorks 兼容边界**　原生文件采用已保存的显示数据，无法重建特征树、配合或切换配置。版本、保存设置、轻量化状态和丢失引用都会影响结果。出现缺失提示时，点击顶部文件名查看详情。Windows 版还会按文件名查找装配体同一目录下的本地零件。若预览不完整，可在安装了 eDrawings 的 Windows 电脑上用菜单继续查看，或从源软件导出包含完整几何的 STEP。

**尺寸仅供参考**　包围盒、剖切填充和两点测距均来自三角网格。曲面离散误差、开放曲面和单位假设都会影响读数。请用原始 CAD 模型核验加工和检测尺寸。

### 颜色或细节不符合预期时

打开装配体时，可把同目录的 `.sldprt` 和 `.sldasm` 一起选中。查看器优先使用装配体保存的形状与实例配色，再用配套零件补充可匹配的外观。找不到颜色的部分用默认色显示。「零件底色」仅对有可用底色的部件生效，重新打开文件会恢复「保存的外观」。贴图、贴花、复杂材质和其他显示状态可能与源软件不同。

想看更细的圆孔时，在「显示设置 → 预览质量」选「精细」，再点「按当前质量重新加载」。此操作可重新细分 STEP 等曲面文件。SLDPRT 和 SLDASM 使用保存时的网格，放大时能改善显示效果。若轮廓仍有折线，可从源软件导出 STEP。

## 浏览操作

点击右上角的 **EN** 或 **中文** 可切换语言，模型、视角、选择、剖切、爆炸和测距状态均保留。也可在「显示设置 → 界面语言」中选择。首次使用时，中文系统默认简体中文，其他系统默认英文。

默认采用 SOLIDWORKS 风格的[中键操作](https://help.solidworks.com/2025/english/SolidWorks/sldworks/r_Middle_Mouse_Button.htm)和[坐标轴操作](https://help.solidworks.com/2025/English/SOLIDWORKS/sldworks/r_reference_triad.htm)。下表列出 3D Look 实际支持的操作。

| 想做什么 | 操作 |
| --- | --- |
| 选择零件 | 左键单击，`Ctrl` 加单击增选或取消。双击聚焦，右键打开快捷菜单 |
| 框选多个零件 | 左键从左向右拖出蓝框，选择完全包住的零件。从右向左拖出绿色虚线框，选中所有相交的零件。可配合 `Ctrl` |
| 旋转、平移 | 按住中键拖动旋转。`Ctrl` 加中键拖动平移，也可右键拖动 |
| 指定旋转中心 | 中键单击表面，橙点标记中心。中键单击空白处清除。双击中键或按 `F` 适应窗口 |
| 缩放 | 滚轮向下以光标为中心放大，可在设置里反转方向。`Shift` 加中键上下拖动连续缩放。`Z` 缩小，`Shift + Z` 放大 |
| 标准视图 | `Space` 打开视图菜单。`Ctrl + 1–7` 依次为前、后、左、右、上、下、等轴测。也可直接按 `1–7` |
| 正视于 | 单击模型表面后按 `Ctrl + 8` 或 `8`。根据所点三角面法线对齐，再按一次翻转。曲面上的结果取决于网格细分 |
| 微调视角 | 方向键旋转 15°，加 `Shift` 旋转 90°，加 `Ctrl` 平移。用 `Alt` 加中键拖动或左右键绕视线滚转 |
| 坐标轴 | 点击左下角的 X、Y、Z 轴端正视，再次点击翻转。加 `Shift` 绕该轴转 90°，加 `Alt` 转 15°，同时按 `Ctrl` 反向 |
| 隐藏、显示、隔离 | 鼠标悬停在模型上按 `Tab` 隐藏该零件，`Shift + Tab` 恢复光标下的隐藏件。`H` 切换选中项可见性，`I` 隔离或退出隔离 |
| 检查和复位 | `S` 剖切，`X` 爆炸，`M` 两点测距。`Esc` 退出当前工具或取消选择，`Home` 复位，`?` 查看帮助 |
| 打开与导出 | `Ctrl + O` 打开文件，`P` 保存 PNG。点击文件名或文件菜单可导出 GLB |

浏览器可能优先处理 `Ctrl` 加数字等组合键。此时可直接按数字键或使用右上角的「标准视图」。只有触控板或左键时，点底部的「旋转」或「平移」即可拖动，点「选择」返回框选。

**经典模式**保留 v1.0 的左键拖动旋转、右键或中键平移、向上滚轮放大。`F` 优先聚焦选中项。切换鼠标方案时会恢复该方案的默认滚轮方向，可再单独修改。语言、鼠标方案和滚轮方向保存在本机。

**触屏**上单指旋转，双指平移或捏合缩放，轻点选择，双击聚焦。点击方位立方体切换方向，点右上角「…」打开设置或导出。查看内嵌工程图时，单指拖动平移。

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
npm run test:lighting
```

`npm run build` 会生成 `dist/3D-Look.html` 和 Windows 内嵌资源。界面测试默认使用已安装的 Microsoft Edge，可将 `BROWSER_CHANNEL` 设为 `chrome`。

**Windows** 需要 Visual Studio C++ 桌面生成工具、Windows SDK 和 Windows PowerShell。运行 `npm run build:win`。脚本自动获取并核对指定版本的 WebView2 SDK。也可设置 `WEBVIEW2_SDK` 指向已解压的 NuGet 包根目录，离线重复构建。

**Android** 需要 JDK 21、Android SDK Platform 35 和 Build-Tools 35.0.0。配置 `JAVA_HOME` 与 `ANDROID_HOME` 后运行 `npm run build:android`。脚本使用本机生成的开发证书为预览包签名，证书只在 `build/` 中保存。构建全部版本后运行 `npm run checksums` 更新校验文件。

项目原创代码和示例按 [MIT 许可](LICENSE) 提供。第三方库保留各自的许可，详见 [THIRD_PARTY.md](THIRD_PARTY.md)。
