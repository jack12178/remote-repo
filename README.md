# zf · 郑福的 AI 工作台

**[下载完整源码 ZIP](https://github.com/jack12178/remote-repo/archive/refs/heads/zf-agent-studio.zip)** · [前端](web/) · [后端](backend/main.py) · [数据库](backend/schema.sql) · [视频任务](backend/video.py) · [部署指南](guides/deploy.md) · [验收测试](tests/fullstack.py)

一个可自托管的个人项目，取材于得物企业助手与携程内容生产两个实习场景。使用 Python、FastAPI、SQLite、原生 JavaScript 和 FFmpeg。支持多人分别注册、保存各自的周报和制作短片。项目独立编写，未接入企业内部平台。

![工作台登录](guides/server-login.png)

## 快速启动全栈版

安装 Docker Desktop 或 Docker Engine 与 Compose v2，启动 Docker。下载 ZIP 并完整解压，在包含 `compose.yaml` 的目录打开终端，运行第三行即可。也可用 Git 从头开始。

```bash
git clone --branch zf-agent-studio --single-branch https://github.com/jack12178/remote-repo.git
cd remote-repo
docker compose up -d --build
```

打开 [本机工作台](http://127.0.0.1:18762/)，点击 **首次使用，创建账号**。默认只监听本机，无需 API Key。第一次构建需要联网下载镜像和依赖。服务状态见 [健康检查](http://127.0.0.1:18762/api/health)，接口文档见 [OpenAPI](http://127.0.0.1:18762/api/docs)。停止时运行 `docker compose stop`。

| 运营周报 | 酒店短片 |
| --- | --- |
| ![运营周报](guides/server-report.png) | ![酒店短片](guides/server-story.png) |

1. **得物场景**　录入一周触达人数，先将成交人数留空，保存后显示待补。点击编辑并输入 0，再保存，检查转化率变为 0.0%。切换表格或列表偏好，生成最近四周摘要或下载 CSV。支持选配 DeepSeek 分析。
2. **携程场景**　搜索素材，指定要替换的镜头，修改字幕并提交。后台将三张图合成为 15 秒 720p 无声短片。打开任务记录，可中止、续跑、播放和下载 MP4 或 SRT。复制任务只改字幕时，已缓存的画面可全部复用。
3. **持久化**　关闭浏览器后任务仍运行。SQLite、片段缓存和成片写入 Docker 数据卷。重启后登录同一账号即可查看。

## 两段实习的业务流程

| 得物 · 周报审核与实时事件 | 携程 · 行程冲突与时间调整 |
| --- | --- |
| ![审核周报](guides/server-audit.png) | ![攻略校验](guides/server-route.png) |

- **运营周报 → 执行记录**　导入 CRM 和 ERP 两份 CSV，按客户去重、排除未触达成交、比较上周数据。审核后再入库。展开导入区点「填入示例」即可复测。
- **知识记忆 → 排障助手**　保存知识、偏好和日志，按来源召回证据。任务支持事件推送、失败重试、中止与续跑。
- **旅游攻略 → 图卡下载**　校验杭州一日游，顺延冲突站点并导出文本或逐站 SVG 压缩包。
- **酒店短片 → 任务记录**　上传图片、修改标签、搜索素材、起草分镜、生成封面并合成 MP4。

[查看两份 CSV 样例、源码对应关系与复测命令](guides/implementation.md) · [环境变量模板](.env.example)

默认本地运行。可在服务端选配 DeepSeek 分析和分镜文案、高德驾车路线。订单来自导入数据，封面由模板排版，短片使用静态图片和可切换字幕，部分播放器需另载 SRT。未连接企业内部数据库或生成式视频模型。

## 版本选择

| 入口 | 运行方式 | 保存位置 |
| --- | --- | --- |
| 全栈工作台 | Docker 或 [Python 本地运行](guides/deploy.md) | 服务端数据库和文件 |
| GitHub Pages、zf.html | 静态演示，含七个模拟场景 | 浏览器 |
| zf-deepseek.zip | 旧版 Windows 演示和本机对话代理 | 浏览器 |

## 静态演示源码

| 项目 | 从这里读代码 | 可以复现的行为 |
| --- | --- | --- |
| 得物 · 企业助手 | `Dewu.weekly` | 区分未到、跨周、零成交、空分母，校验成交数 |
| 得物 · 长期记忆 | `Dewu.preference` | 输入「周报请用列表」，识别重复表达，含混输入保留原值 |
| 得物 · 排障任务 | `Dewu.advance` | 取消、从检查点续跑，按执行编号忽略旧任务回调 |
| 携程 · 素材检索 | `Ctrip.rank` | 相关度和画质按 7 比 3 加权，搜索「泳池 夜景」筛选素材 |
| 携程 · 分镜复用 | `Ctrip.pending`、`Ctrip.retry` | 比对图片、文案与时长，保留输入未变的成功镜头 |
| 携程 · 字幕交付 | `Ctrip.subtitles` | 改旁白、重试并审核，下载可导入剪辑软件的 SRT 字幕 |

这里实际实现了计算、规则判重、状态转换、检索排序、快照比较与文件导出。外部 CRM、ERP、日志、地图和视频生成服务均为模拟。简历中的优化指标描述实习工作，本项目未连接企业 Redis、Elasticsearch 或生产 Agent 集群。

## GitHub Pages 部署

本分支已包含可直接发布的 [docs](docs/) 静态文件，无需 Actions、构建命令或密钥。

1. 仓库管理员打开 **Settings → Pages → Build and deployment**。
2. Source 选 **Deploy from a branch**，分支选 **zf-agent-studio**，文件夹选 **/docs**，点击 **Save**。这是开启公开部署的步骤。
3. 部署完成后以 Pages 面板显示的地址为准。以站点首页为起点，`#dewu` 和 `#ctrip` 直达两条业务线，`mobile/` 和 `about/` 可直接访问。路径兼容仓库名子目录。

静态站只使用浏览器本地规则，不会向 DeepSeek 发送请求。请勿把 API Key 放进网页或提交到 Git。需要模型对话时，运行下方本地服务。

## 从源码运行和验证

在本分支根目录执行。开发时编辑 `public/` 内的文件，勿直接修改打包产物。

```bash
python3 preview.py                  # 开发预览 http://127.0.0.1:18761/
```

另开终端执行以下命令。业务测试使用 Node.js 18+ 内置测试框架。浏览器测试需要 Python Playwright 和 /usr/bin/chromium。

```bash
node --test tests/domain.test.js    # 两个业务模块的回归测试
python3 offline.py                  # 更新 zf.html 与 docs 发布目录
python3 tests/pages.py              # 在临时 /remote-repo/ 子目录测试打包版
python3 tests/workflows.py          # 验证开发服务的页面及业务流程
python3 tests/standalone.py         # 验证单文件版
python3 package_demo.py             # 重新生成不含真实密钥的 Windows 包
```

## DeepSeek 对话版

[下载 Windows 演示包](https://github.com/jack12178/remote-repo/raw/refs/heads/zf-agent-studio/zf-deepseek.zip) · 需要 Python 3.9+，无需安装第三方库。

1. 完整解压后，打开 `DeepSeek配置.txt`，将密钥粘贴到 `DEEPSEEK_API_KEY=` 后保存。直接使用源码时先复制 `DeepSeek配置模板.txt` 为 `DeepSeek配置.txt`。
2. 双击 `start-deepseek.bat`，或运行 `python3 preview.py --deepseek --open`。浏览器会打开会话收件箱。
3. 发送「帮我总结本周转化表现」。补齐 ERP 数据后回到会话提问，查看模型如何结合最新状态回答。

本地服务仅读取根目录配置文件，未填写时依次尝试同名环境变量和终端隐藏输入。配置是明文，切勿分享或提交。仅在 DeepSeek 模式发送问题时调用官方 deepseek-flash，发送本次问题、当前会话最近三轮 AI 对话和模拟工作台摘要，按账户用量计费。切换本地演示可停止后续 API 调用。已保存的回答仍保留在浏览器中。

运行 `python tests/chat.py` 可用模拟接口测试。运行 `python package_demo.py` 重新打包，配置文件始终为空。

## 离线版

**[下载单文件版 zf.html](https://github.com/jack12178/remote-repo/raw/refs/heads/zf-agent-studio/zf.html)** · 保存到电脑后用浏览器打开。图片、样式和脚本都已内嵌。会话和进度使用浏览器本地存储，不同设备间不共享。部分浏览器会限制本地文件的存储，遇到问题可用下方预览命令。

## 建议体验顺序

1. 进入「会话收件箱」，询问本周转化率。打开回复中的周报，补齐订单后下载周报。切换长期偏好，再次下载可比较表格与列表两种格式。
2. 在「任务中止与续跑」点击中止。刷新后打开「任务中心」，筛选待处理任务，从检查点继续排障。
3. 进入「视频工作区」，先重试早餐镜头。替换首镜素材，再保存第二镜的旁白修改。生成时可看到两镜重做、一镜复用。审核通过后下载分镜清单。
4. 任务中心可查看操作记录，也可重置本浏览器中的演示数据。离线助手使用预设规则，视频工作区模拟分镜状态，不会合成或发布真实视频。

![桌面工作台](docs/desktop.png)

## 得物 · 企业级 Multi-Agent 平台

- **跨系统周报**　切换到「订单未到」，再补齐订单。对比「本周成交 0 人」时的转化率。
- **长期记忆**　分别提交相同、相似和相冲突的偏好，查看去重与替换结果。
- **任务治理**　中止排障，再从检查点续跑，观察哪些步骤可以复用。

## 携程 · 社媒 AIGC 智能营销平台

- **攻略校验**　调整到达时间，消除跨页行程冲突。
- **酒店视频**　仅补做超时的早餐镜头，复用外景和客房分镜。
- **素材检索**　切换湖景、早餐和亲子主题，比较素材排名。
- **生图重试**　比较限流后退避重试和超时后查询原任务两种处理方式。

## 工作区截图

| 会话收件箱 | 任务中心 |
| --- | --- |
| ![会话收件箱](docs/inbox.png) | ![任务中心](docs/tasks.png) |
| ![分镜编辑](docs/video.png) | ![素材选择](docs/assets.png) |

## 本地预览

在本分支根目录运行 `python3 preview.py`，打开 http://127.0.0.1:18761/ 。无需安装依赖。移动版位于 `/mobile`，个人介绍位于 `/about`。

<img src="docs/mobile.png" width="350" alt="手机工作台">

静态文件位于 `public`，无需构建。图标使用 Lucide，许可见 [lucide-license.txt](public/lucide-license.txt)。


修改 public 后运行 `python3 offline.py` 更新单文件版。回归测试使用 Python Playwright 与 /usr/bin/chromium。在项目根目录启动预览后，另开终端执行 `python3 tests/workflows.py` 和 `python3 tests/standalone.py`。后者用本地请求拦截加载打包文件，检查单文件导航与分镜审核。

演示照片来自 [Unsplash](https://unsplash.com/license)，仅作场景示意。原图来源如下。

- [图片 1470770841072-f978cf4d019e](https://images.unsplash.com/photo-1470770841072-f978cf4d019e)
- [图片 1533089860892-a7c6f0a88666](https://images.unsplash.com/photo-1533089860892-a7c6f0a88666)
- [图片 1542314831-068cd1dbfeeb](https://images.unsplash.com/photo-1542314831-068cd1dbfeeb)
- [图片 1564501049412-61c2a3083791](https://images.unsplash.com/photo-1564501049412-61c2a3083791)
- [图片 1566073771259-6a8506099945](https://images.unsplash.com/photo-1566073771259-6a8506099945)
- [图片 1611892440504-42a792e24d32](https://images.unsplash.com/photo-1611892440504-42a792e24d32)
