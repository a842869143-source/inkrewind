# 拾页 InkRewind

**“老师，上一页还能看吗？”**

用旧手机当实物展台。翻页或擦板后，拾页会尝试留下变化前的稳定画面。把上一页放回大屏，另一边继续写新题。

[直接体验](https://a842869143-source.github.io/inkrewind/?lang=zh#demo) · [下载单文件离线版](https://github.com/a842869143-source/inkrewind/releases/latest/download/InkRewind.html) · [11 秒中文演示](https://github.com/a842869143-source/inkrewind/releases/latest/download/InkRewind-zh.mp4) · [示例讲义 PDF](https://github.com/a842869143-source/inkrewind/releases/latest/download/lesson-zh.pdf) · [English](README.md)

[![拾页的双页对照。左边是上一页的勾股定理，右边继续讲公园近路。](docs/assets/compare-zh.png)](https://a842869143-source.github.io/inkrewind/?lang=zh#demo)

## 先点一次“翻一页”

打开[示例讲义](https://a842869143-source.github.io/inkrewind/?lang=zh#demo)，无需登录或授权摄像头。点 **翻一页**，刚才的例题会出现在已存页面里。点开那页，在电脑上按 **F** 再按 **B**，就能两页同屏。

示例讲义和真实课堂分开保存。打开摄像头或导入视频后，会切换到课堂列表。

## 怎么在教室用

| 手边有什么 | 操作 |
| --- | --- |
| 一部旧手机 | 用系统浏览器打开网页版，点 **开摄像头**，固定在纸面上方。手机自己就能存页、回看和导出。 |
| 手机和接投影的电脑 | 先让两台设备连接同一个允许互访的 Wi-Fi。电脑点 **连接手机**，用自己的手机扫码，确认两边六位数字一致再接收。手机也能遥控电脑存页。 |
| USB 展台或摄像头 | 电脑点 **开摄像头**，允许后按需切换设备。画面方向不对可以旋转。 |
| 不能装软件、没网的教室电脑 | 提前下载 [InkRewind.html](https://github.com/a842869143-source/inkrewind/releases/latest/download/InkRewind.html) 放进 U 盘，用较新的桌面浏览器双击打开。这个版本支持本机拍摄和视频，手机配对需要网页版。 |
| 已有录课视频 | 点 **导入视频**，本机静音播放，边播边找页。支持的格式取决于浏览器。 |

镜头保持固定，纸面或白板尽量占满画面。翻页或擦除前后，把手移开，各停约一秒。**最后一页请手动点“存下此页”**，因为它后面没有下一次翻页。

## 存错或漏存怎么办

检测器比较前后两张稳定画面上的笔迹。镜头晃动、浅色铅笔、只擦一小块、手长时间遮挡和相似版式都可能误判。

拖动时间条，找回最近约 20 秒内的画面，再点 **补存这一帧**。缓存有容量限制，复杂画面能回看的时间可能更短。回看时后台仍会继续采集。即使关掉自动存页，回看仍可用。

| 快捷键 | 用法 |
| --- | --- |
| ← 和 → | 翻看已存页，从最后一页回到实时 |
| F 和 B | 进入全屏，再切换两页同屏 |
| R 和 S | 回看，再存下需要的画面 |
| Esc | 退出全屏、放大或回看 |

## 分享前先检查

1. 点开每张已存页，用 **遮住姓名** 框住姓名、人脸等信息。导出时会用实色覆盖对应像素。每一页都需要单独检查。
2. 点 **导出与分享**，只勾选要发的页面。可导出 PDF、单页图片或最多六张拼成的长图。文件不加水印，支持系统分享的设备可以直接调出分享菜单。
3. 想推荐给同事，点 **分享工具**。链接和二维码只打开示例，不带课堂照片或手机配对信息。

**请在刷新、切换语言或关闭标签前导出。** 页面仅存在本次标签页的内存中。公用电脑上，用完点 **结束 → 下课清除**。下载到磁盘上的文件需要另外保管。

本机拍摄和导入视频不需要账号。应用不申请麦克风，不把课堂画面发到服务器处理。手机配对会使用 [PeerJS Cloud](https://peerjs.com/client/faq) 交换连接信息，服务可见 IP 和连接元数据。视频使用 WebRTC 直连，没有配置中继。校园网隔离设备时，可以直接用手机、USB 展台或本地视频。[数据处理与边界](docs/privacy.md)

## 从源码运行

需要 Node.js 22.18 以上或 24 系列，以及 npm。

```sh
npm ci
npm start
```

访问 [本机页面](http://localhost:4173/inkrewind/)。执行 `npm run build` 会生成静态站点 `dist/` 和单文件 `portable/InkRewind.html`。跨设备使用摄像头请将静态站点部署到 HTTPS。手机无法通过电脑的 localhost 地址配对。

[检测机制](docs/detection.md) · [参与开发](CONTRIBUTING.md) · [反馈漏页或误存](https://github.com/a842869143-source/inkrewind/issues/new?template=page.yml) · [MIT 许可](LICENSE)

反馈时请用虚构题目复现。写清设备、光线和翻页动作就很有用，切勿上传真实学生作业或配对码。
