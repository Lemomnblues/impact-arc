# 破势 · IMPACT

[在线演武](https://lemomnblues.github.io/impact-arc/) · [崩山裂地](https://lemomnblues.github.io/impact-arc/?t=7.56) · [天雷破阵](https://lemomnblues.github.io/impact-arc/?t=10.2) · [观看 60 fps 视频](https://lemomnblues.github.io/impact-arc/assets/impact.mp4)

一段可以转动视角、慢放和逐击查看的三维剑斗。六式动作共 15.4 秒，包含 15 个命中点。网页默认静音，点击右上角的「开启音效」即可听到挥刃、破甲、碎石和雷击。

[![重甲守卫被金色剑弧击中的实时渲染画面](public/assets/cover.jpg)](https://lemomnblues.github.io/impact-arc/)

## Houdini 离线成片

[播放 1080p MP4](https://lemomnblues.github.io/impact-arc/film/impact-houdini.mp4) · [下载原文件](https://github.com/Lemomnblues/impact-arc/raw/refs/heads/main/docs/film/impact-houdini.mp4?download=1)

15.4 秒，30 帧/秒，58.3 MB，含立体声音效。使用 Houdini 默认人物 Electra 和 Mantra 渲染，保留 Apprentice 水印，仅供非商业学习与交流。片中有快速闪光。

## 操作

| 操作 | 鼠标、触控或键盘 |
| --- | --- |
| 播放或暂停 | 轻点画面，或按空格 |
| 重放招式 | 点击底部招式，或按 `1` 至 `6`。按 `0` 从头播放 |
| 对准命中瞬间 | 按 `←` 或 `→`，自动暂停在命中停顿内 |
| 前后步进 | 按 `,` 或 `.`，每步 1/30 秒 |
| 观察动作 | 拖动旋转，滚轮或双指缩放，按 `R` 复位 |
| 音效、界面与全屏 | `M` 切换音效，`H` 隐藏或恢复界面，`F` 切换全屏 |
| 播放设置 | 可选 0.25× 到 1.5× 的速度，切换循环，减弱震动与闪光 |

画面包含快速运动和强光。系统启用「减少动态效果」时，页面会暂停在静帧，并减弱镜头震动与闪光。支持 WebGL 2 的浏览器实时渲染场景。其他设备可使用 [视频兼容模式](https://lemomnblues.github.io/impact-arc/?video)，保留选招、变速与进度控制，视角固定。

要分享一个动作细节，可以在链接后加 `?pause&t=8.64`，以秒为单位指定停留位置。加上 `&clean` 可以隐藏界面。

## 打击感从哪里来

- **动作与停顿**　[动作表](src/score.json) 给每次命中独立的力度、方向与停顿时长。飞刃最短停顿 27 毫秒，终击停顿 117 毫秒。角色短暂停住时，镜头、声音、尘土和火星继续运动。
- **刀刃与受力点**　[双骨骼逆向运动学](src/fighter.js) 约束手臂与握柄。[剑刃轨迹](src/edge.js) 按 240 Hz 采样，飞刃离手、回收和重新握持连续过渡。裂地与雷击时剑尖锁在落点。
- **材质与破坏**　[Houdini](art/houdini/) 输出刀光曲面、放电曲线和 124 块 Voronoi 碎石。[Sculta](art/sculta/) 构建两名角色的 376 个闭合部件，每名角色使用 16 个关节。Three.js 在浏览器内处理运动、动态照明、粒子、泛光和冲击波折射。
- **听觉反馈**　[混音脚本](tools/mix.py) 将 30 种 SFX Kit 素材与金属摩擦、气压瞬态和电弧噪声叠加。重击前压低环境声，命中后展开低频与碎屑尾音。打开音效后使用 Web Audio 时钟驱动画面。

本项目按照参考片的动作节奏重新制作了角色、特效和音轨。仓库不含参考视频或其原声。兼容视频由本项目的三维场景逐帧渲染。

## 本地运行

使用 Node.js 22.12 或以上版本。运行网页所需的模型、特效与声音已打包，无需安装制作软件。

```sh
npm ci
npm run dev
```

`npm run build` 将静态站点写入 `docs/`。`npm run preview` 可预览正式构建。GitHub Pages 使用 `main` 分支的 `/docs` 目录，页面资源使用相对路径。

`npm run offline` 会生成 `preview/破势.html`，可直接双击打开，包含音效和兼容视频。

## 重新制作资产

仅修改网页时可跳过这一节。

| 来源 | 操作 |
| --- | --- |
| Houdini 22.0.508 | [节点参数](art/houdini/network.json) 记录了 `/obj/IMPACT_GEOMETRY` 的 SOP 网络。将 `OUT_ARC`、`OUT_DISCHARGE`、`OUT_FRACTURE` 分别导出为 `arc.obj`、`discharge.obj`、`fracture.obj`。保留 `inside` 面组。运行 `node tools/pack-sops.mjs` 生成 `impact.bin` |
| Sculta 0.4.6 | 修改 `art/sculta/*.sculta` 后执行 `node tools/forge.mjs`，检查网格并导出 GLB 与 `duel.bin`。只使用仓库中的 GLB 时，执行 `node tools/forge.mjs --pack`。`--generate` 会从脚本重新生成并覆盖两个 Sculta 文件 |
| 音效 | 安装 Python 3.12、NumPy、SciPy、SoundFile 和带 libmp3lame 的 FFmpeg。执行 `python tools/mix.py /path/to/sfx-kit`，目录中需有 `sounds.json` 和 `sounds/` |
| 预览与兼容视频 | 安装 Chrome、带 libx264 的 FFmpeg，执行 `npm run render`。输出 1080p60 的 `preview/破势.mp4`、720p60 的 `public/assets/impact.mp4` 和封面。可用 `FFMPEG` 指定可执行文件路径 |

Houdini 源场景由非商业版制作。仓库中保留可读的节点定义和三份 OBJ 导出，原生场景文件留在本地。改变动作或音效后请重新渲染视频并构建网站。

## 验证

```sh
npm test
npm run build
npm run check:browser
npm run offline
npm run check:browser -- --offline
```

浏览器检查使用本机 Chrome，覆盖桌面、触屏模拟、减少动态效果、音效、时间轴、相机操作、全屏、循环播放与 WebGL 不可用时的回退。设置 `TARGET_URL` 可用相同脚本验证部署后的站点。

## 素材与许可

- [Three.js](https://github.com/mrdoob/three.js) 使用 [MIT 许可](public/assets/three-LICENSE.txt)。
- [Wyzowl SFX Kit](https://github.com/wyzowl/sfx-kit/tree/92780e7ab0cdfb557497a988089c47f46e8c7412) 提供 [CC0 1.0 音效](public/assets/sfx-kit-CC0.txt)。
- 「破势」字标取自 [马善政毛笔楷书](https://github.com/googlefonts/mashanzheng) 字形，附 [SIL Open Font License 1.1](public/assets/Ma-Shan-Zheng-OFL.txt)。
