# zf · 郑福的 AI 工作台

两段实习的交互演示。点击项目卡片进入对应工作台，或直接选择一个场景。业务数据为本地模拟，会话收件箱可选用 DeepSeek。优化指标来自个人简历。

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
