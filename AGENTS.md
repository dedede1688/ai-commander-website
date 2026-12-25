# AGENTS.md · 《AI指挥官》官网

> 接手本项目的任何人或 AI 必读。项目快照见 `docs/README.md`，工作进度在 `docs/进度/`。

## 一、开工前必读

1. **`docs/README.md`** —— 项目是什么、现在什么状态、目录地图、工作进度索引、待办（1 分钟）
2. **`docs/进度/`** —— 读**日期最新的那几份** = 当前状态与最近改动

## 二、三条红线（碰了就会坏）

| # | 红线 | 后果 |
|---|---|---|
| 1 | `release-manifest.json` 是**发布锁**（350 件 SHA-256），只能由 `node tools/build-release-manifest.cjs _site release-manifest.json` 重生成 | 不重生成 → CI 拒绝部署 |
| 2 | **`docs/archive/` 不能删改**：`tools/audit-home-book.cjs:18-29` 硬断言 `2026-10-22-explore-legacy.html` 的 SHA-256 = `CB851A72…` | 审计失败 → 发版挂掉 |
| 3 | **`素材/` 整目录进包**，只放网页资产（印刷母版在 `_archive/书籍印刷/`，`.gitignore` 已加 `素材/*.pdf`） | 误提交 → 59 MB 母版推上线 |

另：`tools/check-release.cjs:74` 规定正式页面不得出现 `docs/archive` 字符串。

## 三、工作进度怎么写（唯一规则）

- **一个工作单元一个文件**，别把几件事塞成一条长记录。
- 位置 `docs/进度/`，命名 **`YYYY年M月D号工作进度-NN[-主题].md`**；同一天做了多件事就 `NN=01`、`02`、`03`…，编号从 01 递增、不重号。
- 每个文件固定五段：

```markdown
# YYYY年M月D号工作进度-NN　主题

## 目标
（这轮解决什么）

## 做了什么
（分点，落到具体文件和结论）

## 改了哪些文件
（新增/修改/移动，列文件名）

## 验证
（跑了哪些命令、结果是什么）

## 遗留与下一步
（没做完的、待确认的）
```

- 结论要**可回查**：引用具体文件、行号、命令输出；判断不了写「未确认」，不写「可能/大概」。
- 写完在 `docs/README.md` 的「工作进度索引」加一行。

> **CI 会拦你**：改了发布面（根 `*.html/*.css/*.js`、`素材/`、`supply-chain/`、`release-manifest.json`）却没同步写进度文件 → `node tools/check-progress.cjs` 失败、**部署被阻断**。
> 确实无需记录时，在提交信息里加 `[skip-progress]` 显式豁免。

## 四、目录纪律

- `docs/` 根目录**只允许** `README.md` + `进度/` 目录；新分析文档 → `_archive/审核档案/分析文档/`。
- **锁定目录，AI 不要动**：`docs/archive/`（CI 哈希锁）、`docs/audit-2026-11-02/`、`docs/mockups/`（已跟踪）。
- `course.html:35,45` 与 `course.css:12` 的**注释**提到 `docs/course-redesign/`（2026-11-06 的历史设计稿，已于 2026-12-25 清理时删除）。仅注释，无运行依赖。
- `_site/` `_stage/` 是构建产物，可重建，别提交；本地数据（`output/` `_archive/` `.dumate/` 等）在 `.git/info/exclude`。

## 五、命令

```powershell
python -m http.server 8000 --bind 127.0.0.1     # 本地预览（静态站，无构建）

node tools/check-data.js                          # 门禁：改完必跑，顺序即 CI 顺序
node tools/audit-home-book.cjs
node tools/audit-members.cjs
node tools/check-release.cjs
node tools/check-progress.cjs
python tools/check-deploy-bundle.py _site
node tools/check-release-manifest.cjs _site release-manifest.json

curl.exe -sI https://www.ai-mmc.cn/              # 线上验收（不带 -k，能回 200 即证书链正常）
```

## 六、发布

- **push `main`** → GitHub Actions 自动门禁 → 打包 `_site/` → 清单比对 → CloudBase 上传 → 清退役文件。
- **发布内容没变就跳过上传**：CI 用 `tools/deploy-state.cjs` 算发布包指纹（与发布清单同一套哈希规则，不含时间戳），指纹存在 Actions 缓存里、**只有上传成功才写入**。内容与上次成功部署一致 → 跳过上传；缓存失效或无记录 → 照常上传。纯文档/纯工具的提交不再赌一次 25~72 分钟的上传。
- 发布面 = 根 `*.html/*.js/*.css` + `robots.txt`/`sitemap.xml`/`CNAME` + `素材/` + `supply-chain/` = **350 件**；`member-data.js` 被 CI 排除。
- 上传增量幂等，单次限时 45 分钟，最多 3 轮。
- 提交前：`git status` 里无 `_site/` `_stage/` `_archive/`；已跟踪文件除本次改动外无意外变更。
- 本机 SSH 不可用，走 HTTPS；报 `GH007` 是账号「阻止暴露私人邮箱的命令行推送」拦截，关闭该设置或改用 `noreply` 邮箱。

## 七、做不到的事

- 不能删 `docs/archive/`（红线 2）；不能手改 `release-manifest.json` 里的哈希；不能往 `素材/` 放非网页资产。
- **不能在没有腾讯云凭证时声称改动了线上**（本机无 `tcb` 登录态），线上操作需在控制台做。