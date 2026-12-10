# Substanz（个人网站）

纯静态网站 + 可视化后台（Sveltia CMS）。界面是英文，五个页面：Overview / Gallery / Books / Shop / Phantom Limb。

- 公开页面：`index.html`，内容全部来自 `content/*.json`。
- 后台：访问 `/admin/`，可以加画、加本、填幻肢 demo 的链接、改首页文字和外部链接。
- Shop：微店没有可以给静态网站读取的公开接口，所以在售商品是在后台「Shop」里手动维护的列表，上新、下架时在后台改一下。
- 音乐栏：在后台「音乐栏」里加曲目后，右上角才会出现播放条。浏览器不允许网页一打开就出声，所以实际是访客第一次点页面时开始播；访客按过暂停后，下次来不会再自动播。
- 图片上传到 `images/uploads/`。
- 幻肢 demo：把 demo 的文件（含它自己的 `index.html`）放进 `phantom-limb/` 文件夹，再在后台「Phantom Limb」里把链接填成 `phantom-limb/`。

## 本地预览

```bash
python3 -m http.server 8000
```

打开 http://localhost:8000 看网站，http://localhost:8000/admin/ 进后台（用 Chrome/Edge，选择 “Work with Local Repository” 并选中本文件夹）。

## 上线后登录后台

打开 `你的网址/admin/`，用 GitHub 的 Personal Access Token 登录，保存时会自动提交到仓库并重新发布。

## 改外观

颜色和字体都在 `assets/style.css` 顶部的 `:root` 里。左侧色条的颜色也可以直接在后台「基本设置」改。字体 Atkinson Hyperlegible 和 Markdown 解析器 marked 都放在 `assets/` 里，不依赖外部 CDN。

## 隐藏页

连点三下左上角的网站名（Substanz）会进入 Register：莫比斯小机构登记列表，黑底白字。点一下网站名回到 Overview。条目在后台「Register」里维护，内容在 `content/registry.json`。

## 3D 画廊（Walk in）

Gallery 页的折叠按钮后面有「Walk in」，点开是只挂油画的 3D 展厅（`assets/hall3d.js`，three.js 放在 `assets/vendor/`，只在点开时才加载）。表馆进去是白墙橡木地板的画廊，里馆进去是炭灰墙、深色水泥地的版本（包括「仅里馆」的油画）。

- **等比**：按后台「Size」的真实尺寸挂（认 F/P/M/S 号数和 `172 × 182 cm` 这类写法）。没填尺寸的油画暂按 F30 挂，标签里不显示尺寸；在后台补上 Size 就自动变成真实大小。
- **场景**：按真实尺寸建好后整体放大 1.15 倍显示（视线高度仍是 1.6 m，所以画和空间看起来都更大一些）；原尺寸层高约 3.5 m、门高 2.3 m；挂画中心线 145 cm；每张画一盏轨道射灯，画后有一点投影，右侧有说明卡；展室中间一张长凳。
- **双面画**：后台某张画填了「是哪张画的背面」（比如《冰箱》填「夏夜的阳台」），3D 展厅里它就不单独挂，而是成为那张画的背面：点那张画会把它从墙上取下，拖动可以翻转，翻到背面时下方简介换成背面那张的；再点一下挂回去。普通 Gallery 页里两张照常显示。
- **动线**：门厅 → 展室，从西墙南端进门，沿西、北、东、南墙顺时针看，看完回到门口。
- **操作**：拖动看四周；点地面走过去；点画走到画前；点说明卡镜头凑近读，再点一下退回；「Next / Previous」按动线走；右上角平面图可以点；电脑上可用 W A S D / 方向键。

## Study Board（学习板）

左侧菜单 Shop 下面的「Study Board」。输入框写一条，回车就变成板上的一张卡片：卡片可以随意拖；先点选一张卡片再输入，新卡片会放在它旁边并连线；双击（手机上连点两下）改字；点卡片左边的圈标进度（○ 未开始 / ◐ 进行中 / ● 完全掌握）；拖卡片右边的小黑点到另一张卡片上可以连线，再拖一次就断开；选中后按 Delete 或点 × 删除；右上角 − / + 缩放（30%–200%），点百分比回到 100%，也可以双指捏合或按住 Ctrl/⌘ 滚动；⌘/Ctrl + Z 撤销，⌘/Ctrl + Shift + Z 还原。

改动先存在当前浏览器里（草稿），点「Publish」才写进 `content/study.json` 让所有人看到。Publish 会用后台（/admin/）登录时的 GitHub token；这台浏览器没登录过后台的话，会让你贴一次 token（同一种 token），之后记在这台浏览器里。
