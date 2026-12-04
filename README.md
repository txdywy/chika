# CHTI · Chiikawa 角色性格测试

这是一个无账号的娱乐测试。题目回答和评分留在浏览器，清空站点数据即可删除续答记录。对外分享链接只标识角色，不包含答案、分数或个人副卡；手动复制的文案和保存的海报由用户自行分享。网站使用 Google 和百度的访问统计，浏览器启用 GPC 或 DNT 时不加载统计脚本。

## 本地验证

需要 Node.js 20+ 与 FFmpeg；CI 使用 Node.js 22。浏览器端无需安装依赖。

```sh
npm ci
npx playwright install chromium webkit firefox
npm run build:data
npm test
npm run validate
npm run build:site
npm run test:browser
npm run test:compat
```

`npm run build:site` 从明确的静态文件清单、题库和角色图生成 `dist/`；用本地 HTTP 服务器预览，不要直接用文件协议打开。生成的站点包括每个角色的介绍页和分享页，以及校验文件 `build-info.json`。`npm run build:pages` 可刷新仓库里的静态页面快照；构建日期不会被当作内容更新时间重复写入 sitemap。

GitHub Pages 应选择 **GitHub Actions** 为发布来源。PR 运行构建和回归测试；`main` 只部署通过校验的 `dist/`。

### 角色图片

`image-map.json` 使用与文件内容一致的扩展名。`image-legacy-aliases.json` 仅供构建时保留旧的图片 URL；首页和角色页不要再引用这些旧地址。兼容别名保持原字节，不承诺旧 URL 的 MIME 会随之变化。

兼容性测试覆盖 iPhone / iPad 模拟尺寸、安卓触控尺寸和桌面，分别用 WebKit、Chromium、Firefox。CI 也在 macOS 和 Windows 跑相应引擎。模拟不会验证 iOS 系统分享界面、动态地址栏或真机微信；发布前如有条件请做真机抽查。

### 答题角色图与素材记录

答题贴纸沿用本站角色图鉴里的同源图片。新测试会打乱顺序，先轮完可用角色，返回或续答时保留当前顺序。题卡背景按题号匹配，和角色轮换一样独立于评分。贴纸入场和选中反馈遵循系统的减少动态效果设置。

- `images/scenes/{meadow,night,market,morning}.webp` 是为本站生成的场景插画，使用内置 ImageGen。提示词为「2×2 无边框场景图，采用奶油色纸张上的彩铅与不透明水彩。四格分别为三叶草草地和野餐垫、紫色星空和新月、桃色黄昏市集和三角旗、暖黄色晨间山路。每格中心留给角色贴纸，无文字、人物与标志。」切分后各缩小为 392 × 392 WebP。
- `images/scenes/hong-kong-light-rail.webp` 摄影为 km30192002，采用 CC BY 4.0。旅行题内署名。原图等比缩小并转为 WebP，保持完整构图。共享资源的许可页单独标明了车身角色插画的权利范围。[原图和署名](https://commons.wikimedia.org/wiki/File:MTR_Light_Rail_1133_CRRC_CHiiKAWA_DAYS_theme_tram.jpg) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- 漫画、动画与原作角色资料由用户点击前往原发布站点。新增转载素材应记录权利人和刊登许可。[讲谈社漫画试读](https://news.kodansha.co.jp/comics/9007) · [ナガノ的连载账号](https://x.com/ngnchiikawa) · [官方动画预告](https://www.youtube.com/watch?v=TET5lDDhetM) · [官方角色介绍](https://www.chiikawaofficial.com/characters) · [角色官网使用条款](https://www.chiikawaofficial.com/privacy-policy-1)

### 搭档和角色插画展

吉伊卡哇、小八和兔兔可作为答题搭档。选择随答题记录保存在本机，旧记录默认搭档为吉伊卡哇。搭档参与页面反馈，与计分及分享数据无关。

- `images/companions/trio.webp` 来自 Liam（liamdotarts）的同人模型预览图，网页版已缩放。搭档头像 `chiikawa.webp`、`hachiware.webp`、`usagi.webp` 从该图裁切。[原作与署名](https://sketchfab.com/3d-models/ba9d7c0fe9dc4a4cbfcc57a9bb6e5e18) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- `images/companions/chii.webp` 来自 x2w-soda 的立体吉伊卡哇同人模型预览图，网页版已缩放。[原作与署名](https://sketchfab.com/3d-models/67171ba268ce4ab6a7f3f94db9c9a8eb) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- `images/companions/voxel.webp` 来自 adiobrick 的像素三人组同人模型预览图，网页版已缩放。角色由ナガノ创作，许可针对上述作者的同人作品。[原作与署名](https://sketchfab.com/3d-models/4a81693d72fe4e1eba4c906ffa306e5a) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

### 透明角色图

`image-cutouts.json` 指定了 11 张原先带底色的角色图在答题卡、图鉴和海报中使用的透明 WebP。`images/companions/*-cutout.webp` 是 Liam 的三张搭档头像的去底版本。图片以原图作为内置 ImageGen 的编辑目标，分别提示「只移除纸底、边框或环境背景，保留原图角色轮廓、姿势、表情、浅色填充、配饰和可见署名，输出真实 RGBA 透明边缘」。压缩前清理近乎透明的杂点，并将接近不透明的像素归为不透明。原图和旧链接仍通过角色图片清单可用。


### 素材观察室

`/asset-preview/` 是一张独立的设计页，提供已发布的角色原图与透明 WebP 对照、背景切换，以及动画、电影海岛篇和季节造型的官方参考外链。未新增答题角色或评分数据。海岛配件图集 `images/scenes/island-props-v1.webp` 是为本站原创生成的透明 WebP（海浪、扇贝、海玻璃、珊瑚、珍珠贝与帆船），不是官方片中场景或角色图。

海岛故事的 6 个透明贴纸位于 `images/scenes/film/`，根据[电影官方日历](https://chiikawa.toho-movie.jp/download.html)抠图并局部改绘，不是官方提供的分层素材。仅用于站内场景装饰，不改变题库、评分或分享卡。©ナガノ / 2026「映画ちいかわ」製作委員会。

### 答题贴纸池

`quiz-stickers-v1.json` 初版管理 37 张透明 WebP（本版见下文）：东宝电影角色分离裁切，以及篝火主视觉、动画、水果、彼得潘、冬日、野餐、乐园等来源的贴纸改绘。单张署名与参考原页见 `/asset-preview/#sticker-deck`。新增或替换美术应使用新 ID，避免破坏已保存答题顺序或缓存。贴纸只作显示，不是评分项或结果角色。个人结果卡会带回一张本轮出现过的贴纸，并在刷新后保留。


### 每题的对白明信片

历史初版中，`quiz-art.js` 按题目 ID 配对独立对白和 `images/quiz-dialogue-v1/` 的 24 张透明 WebP。这套图是两张 AI 辅助同人画稿经逐张分离、清理透明边缘后制作的，不取自前述 37 张或官方海报。角色原作：ナガノ。新题可有自己的对白，旧题换序不会配错；无图时保留文字和固定槽位，不阻塞答题。更换同一张图应更新素材目录版本，避免缓存复用。

### 原作角色素材 v2

首页相册、搭档与答题对白改用动画官网、东宝电影角色页和 Spiralcute 官方角色介绍中可确认出处的角色。角色图仅提取原来就存在的透明图层、去除图外文字信息并缩放，不用 AI 重绘。24 张独立对白图和新加入的轮换图逐项登记在 `native-art-v2.json`；具体授权不等同于官方网站来源。答题文案是本站的海岛小故事，不是影视台词。历史 3D、改绘和早期草稿区分标注；7 个退役贴纸 ID 在旧答题顺序中自动映射到新图片，不清答题记录。题库、计分和角色阵容不变。
