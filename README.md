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

答题插画沿用本站角色图鉴已发布的同源图片；新测试会打乱顺序，先轮完可用角色，返回或续答时保留当前顺序。图片是装饰，加载失败不会阻断答题；没有引入外链图片、额外素材下载或新的评分输入。

角色名称和造型可参考[动画官网](https://www.anime-chiikawa.jp/)和[发行方角色介绍](https://www.chiikawaofficial.com/characters)。这两处供查阅，不作为网站图片来源；新素材应记录权利人和明确的刊登授权，不能把[官网的使用条款](https://www.chiikawaofficial.com/privacy-policy-1)当成转载许可。
