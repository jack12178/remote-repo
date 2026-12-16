# 自托管与开发指南

## 全栈运行结构

```mermaid
flowchart LR
  U[浏览器] --> P[Caddy HTTPS 可选]
  P --> API[FastAPI]
  API --> DB[(SQLite)]
  API --> AI[DeepSeek 可选]
  DB --> W[单进程任务线程]
  W --> F[FFmpeg]
  F --> V[分镜缓存与成片]
  V --> API
```

默认启动一个 Uvicorn 进程。后台线程按提交顺序取任务，编码时每约 250 毫秒检查取消状态。每个账号最多同时有三个排队或执行中的任务。缓存按账号、图片内容和编码规格区分，字幕单独封装。周报、诊断和封面另有一个任务线程。服务启动时将上次未完成的运行中任务重新排队，复用已经写完的素材。请保持单副本、单 worker，避免多进程重复领取任务。

## 本地开发

使用 Python 3.12。Windows 可用 `.venv\\Scripts\\python.exe` 替代下面的 `.venv/bin/python`。已有系统 FFmpeg 时优先使用，缺少时使用 imageio-ffmpeg 提供的程序。

```bash
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python -m uvicorn backend.main:app --host 127.0.0.1 --port 18762
```

本地 Python 从系统环境变量读取配置，默认数据目录为仓库下的 `data/`。Compose 从根目录 `.env` 读取配置。不要将密钥放进 public、web、docs 或任何会提交的文件。

| 变量 | 作用 |
| --- | --- |
| ZF_PORT | Compose 绑定本机端口，默认 18762 |
| ZF_INVITE | 非空时注册需邀请码。公网版本必须配置 |
| DEEPSEEK_API_KEY | 选填，留空时本地汇总仍可运行 |
| ZF_SECURE | 仅 HTTPS 站点设为 1，开启 Secure Cookie，HTTPS 覆盖文件自动设置 |
| DOMAIN | HTTPS 站点的完整域名，不带协议或路径 |
| ZF_DATA | Python 服务的数据路径，Compose 固定为 /data |

DeepSeek 仅在用户选择后调用。周报发送本次问题、最近四周摘要、格式偏好、召回记录片段及当前会话最多三轮模型对话。分镜发送标题、素材名称和标签，不上传图片。两种功能共享额度。按 UTC 自然日限制每账号 10 次、全站 100 次，失败尝试也计数。密钥由服务端持有，费用由配置者承担。默认不开启。对话与报表存储在数据库中，演示时请使用虚构数据。

## 在有域名的服务器上部署

准备运行 Docker 的 Linux 服务器和指向它的域名，确保可用 TCP 80、443，且没有其他服务占用这两个端口。使用 README 的 Git 命令取得源码。第一次部署将 `.env.example` 复制为 `.env`，填写 DOMAIN、随机生成的 ZF_INVITE，可选填 DeepSeek 密钥。不要把填好的文件上传 GitHub。

```bash
docker compose -f compose.yaml -f compose.https.yaml config --quiet
docker compose -f compose.yaml -f compose.https.yaml up -d --build
docker compose -f compose.yaml -f compose.https.yaml ps
```

Caddy 负责申请证书和转发请求。用 HTTPS 访问域名，确认 /api/health 返回 ready，再注册账号测试。不要通过 HTTP 登录 HTTPS 配置下的工作台。GitHub Pages 只支持静态文件，无法启动本服务。

## 可选服务与版本升级

复制 .env.example 为 .env 后按需填写 DEEPSEEK_API_KEY 和 AMAP_KEY。后者需要高德 Web 服务密钥，选择高德路线时逐段发送站点坐标，可能产生费用。留空可使用本地汇总、分镜草稿和离线路程。更改配置后运行 `docker compose up -d --build`，HTTPS 环境沿用上文两份 Compose 文件。原生 Python 启动需在服务进程环境中设置同名变量。

升级前备份整个数据卷。启动时自动创建新表，旧对话进入默认会话。行程展示最近 15 条，知识展示最近 100 条，执行记录展示最近 40 条。[按场景查看运行说明](implementation.md)。

## 维护

- 日志用 `docker compose logs --tail=100 studio` 查看。端口冲突时修改 ZF_PORT。
- 更新前先备份。停用 studio 后执行 `docker compose cp studio:/data ./zf-backup` 导出整个数据目录，妥善保管。恢复时把完整快照放回数据卷并确保容器 UID 10001 可写。不要用 `down -v` 例行停止服务。
- 对话历史返回最近 20 条，视频列表返回最近 30 项，周报返回最近 52 条。这些是显示限制，旧文件不会自动清除。定期检查磁盘。此版本面向小范围邀请体验，未实现找回密码、对象存储、多机调度或租户级容量管理。
- 运行 `python tests/fullstack.py` 需要启动全栈服务、安装 Python Playwright、Chromium 与 ffprobe。测试会创建临时名称的账号和两条短片，请使用测试数据卷。设置 CHROMIUM 可指定浏览器路径，配置了邀请码时在测试进程中同步设置 ZF_INVITE。
- API 使用登录后的同源 Cookie。所有 POST 请求带 `X-ZF: studio` 和 JSON 请求体。字段及返回示例见 /api/docs 和 [前端请求实现](../web/main.js)。
