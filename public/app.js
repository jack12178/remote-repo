const $ = (s) => document.querySelector(s),
  I = (name) => icons[name],
  mobile = location.pathname.startsWith("/mobile"),
  about = location.pathname.startsWith("/about");
const projects = [
  [
    "得物",
    "企业级 Multi-Agent 平台",
    "效率工程部",
    "2026.03 – 2026.08",
    "dewu",
    "AI Agent 开发实习",
    "Spring Boot 3 · AgentScope Java · Redis",
    "多智能体协作、长期记忆与任务治理",
  ],
  [
    "携程",
    "社媒 AIGC 智能营销平台",
    "用户增长营销部",
    "2025.09 – 2026.02",
    "ctrip",
    "研发实习生",
    "LangGraph · Elasticsearch · SnailRetry",
    "旅游攻略、酒店短视频与素材检索",
  ],
];
const scenes = [
  [
    "file-chart-column",
    "跨系统运营周报",
    "汇总 CRM、ERP 与 BI 数据",
    "比对同一周的触达与成交数据。订单缺失时保留进度，恢复后只执行尚未完成的步骤。",
    ["本周成交 12 人", "订单未到", "本周成交 0 人", "上周订单", "无人触达"],
    [
      "CRM · 触达 100 人|ERP · 本周成交 12 人|BI · 转化率 12.0%",
      "CRM · 触达 100 人|ERP · 等待订单，已保存进度|BI · 转化率待补",
      "CRM · 触达 100 人|ERP · 本周成交 0 人|BI · 转化率 0.0%",
      "CRM · 触达 100 人|ERP · 周期不一致，已拦截|BI · 暂不计算",
      "CRM · 触达 0 人|BI · 无有效分母，转化率不适用",
    ],
  ],
  [
    "brain",
    "长期记忆去重",
    "识别重复偏好与冲突信息",
    "已保存偏好「周报使用表格」。先按来源筛选增量消息，再用哈希与相似度判断是否写入。",
    ["周报使用表格", "用表格展示周报", "周报改用列表"],
    [
      "MD5 命中|跳过重复写入|当前偏好 · 表格",
      "文本不同，语义相近|合并相似记录|当前偏好 · 表格",
      "会话加锁 · 检测到偏好冲突|先写入列表偏好，再移除旧记录|当前偏好 · 列表",
    ],
  ],
  [
    "workflow",
    "任务中止与续跑",
    "查看子任务回收和进度恢复",
    "模拟研发排障。主任务按计划依次执行，子任务的进度消息与最终回复分层展示。",
    ["开始排障"],
    [
      "已完成 · 查询知识库|进行中 · 检索日志|等待中 · 汇总原因",
      "已保留 · 知识库结果|已停止 · 日志检索，子任务资源已释放|已保存 · 会话检查点",
      "已复用 · 知识库结果|已完成 · 从日志检索继续|主回复 · 订单同步超时，请核对上游批次",
    ],
  ],
  [
    "map",
    "旅游攻略校验",
    "核对景点间距与行程一致性",
    "校验杭州半日游攻略。对照景点库和模拟路线时间，检查下一页的到达时间。",
    ["紧凑行程", "宽松行程"],
    [
      "09:30 · 离开西湖|预计车程 45 分钟，最早 10:15 到达|冲突 · 原定 09:45 到达良渚博物院",
      "09:30 · 离开西湖|预计车程 45 分钟|通过 · 10:30 到达良渚博物院，两页行程已同步",
    ],
  ],
  [
    "clapperboard",
    "酒店视频分镜",
    "复用已完成镜头，重试失败片段",
    "制作一条 15 秒酒店短片。规划与生成由两个 Agent 协作，快照保存每个分镜的参数和结果。",
    ["查看首次生成"],
    [
      "01 · 湖畔外景  5s　已完成|02 · 窗景客房  5s　已完成|03 · 双人早餐  5s　生成超时",
      "01 · 湖畔外景　复用|02 · 窗景客房　复用|03 · 双人早餐　重试成功|15 秒短片已合成，等待人工审核",
    ],
  ],
  [
    "images",
    "酒店素材检索",
    "按主题相关性和画质排序",
    "模拟 Elasticsearch 加权召回。主题相关度占 70%，画质占 30%，切换主题查看排序。",
    ["湖景", "早餐", "亲子"],
    [
      "湖畔全景 · 96 分|观景阳台 · 88 分|儿童乐园 · 32 分",
      "早餐餐台 · 97 分|湖景餐厅 · 85 分|观景阳台 · 47 分",
      "儿童乐园 · 98 分|家庭套房 · 90 分|湖畔全景 · 42 分",
    ],
  ],
  [
    "image-plus",
    "生图任务重试",
    "分离实时与批量生图队列",
    "模拟封面图任务。限流时延长重试间隔，结果未知时先核对原任务，避免重复扣费。",
    ["实时请求限流", "批量请求超时"],
    [
      "实时队列 · 封面 A|上游限流 · 1 秒、2 秒后依次重试|第三次成功 · 仅保存一张封面",
      "批量队列 · 封面 B|请求超时 · 按原链路标记查询|找到已生成结果 · 无需重复提交",
    ],
  ],
];
const stats = [
  [
    ["记忆重复写入率", "12.6%", "3.1%"],
    ["平均资源回收耗时", "8.2s", "1.6s"],
    ["记忆提取输入 Token", "100%", "68%"],
  ],
  [
    ["攻略内容下架率", "7.4%", "3.2%"],
    ["素材检索 P99", "850ms", "110ms"],
    ["生图成功率", "约 82%", "98.5%"],
  ],
];
const link = (url, icon, t) => `<a href="${url}">${I(icon)}${t}</a>`;
let filter = -1,
  metric = 0;
function render() {
  const k = projects.findIndex((p) => location.hash === "#" + p[4]),
    p = projects[k],
    title = about ? "关于郑福" : p ? p[1] : "工作台概览",
    home = mobile ? "/mobile" : "/";
  if (p) metric = k;
  document.title = title + " · zf";
  $("#app").innerHTML =
    `<aside><a class="logo" href="${home}"><img src="/zf.svg" width="36">AI 工作台</a>
<nav><a class="${!about && !p ? "on" : ""}" href="${home}">${I("layout-dashboard")}工作台概览</a>
${projects.map((v, j) => `<small>${v[0]} · ${j ? "智能营销" : "企业智能"}</small><a class="${k === j ? "on" : ""}" href="/#${v[4]}">${I(j ? "plane" : "bot")}${j ? "AIGC 营销平台" : "多智能体平台"}</a>${scenes.map(([ic, t], i) => (Number(i >= 3) === j ? `<button data-i="${i}">${I(ic)}${t}</button>` : "")).join("")}`).join("")}</nav>
<footer>${link("/about", "user-round", "关于郑福")}<a href="/about"><b class="avatar">郑</b><div>郑福<em>全栈开发工程师</em></div>${I("chevron-right")}</a></footer></aside>
<section><header><button id="menu" aria-label="切换导航">${I("panel-left")}</button><span>zf</span> ${I("chevron-right")} ${p ? p[0] : title}<div class="space"></div><label>交互演示</label>${link(mobile ? "/" : "/mobile", mobile ? "monitor" : "smartphone", mobile ? "桌面版" : "移动版")}<a class="avatar" href="/about">郑</a></header>
<main><h1>${title}</h1><p>${about ? "郑福 · 全栈开发工程师，关注 Java 后端与 AI 应用开发。" : p ? p[0] + " · " + p[2] + "　" + p[5] + "　" + p[3] : "郑福的实习项目集，涵盖企业智能协作与旅游内容生产。"}</p>
<div class="cards">${projects.map(([name, t, team, date, id, role, tech, desc], j) => (p && j !== k ? "" : `<a class="hero ${id}" href="${home}#${id}"><img src="/${id}.svg" alt=""><div><strong>${name}</strong>　${team}</div><h2>${p ? desc : t}</h2><div>${about ? date + " · " + role : p ? tech : desc}</div><b>${p ? "体验首个场景" : "进入项目"} ${I("arrow-right")}</b></a>`)).join("")}</div>
${about ? `<article><h2>我的实习工作</h2><h3>得物 · 企业助手</h3><p>我负责长期记忆降噪和去重，参与跨系统周报的计划编排，并处理子任务进度穿插、中止后资源未释放等问题。记忆提取平均输入 Token 降低了 32%，消息保序测试覆盖 12 类时序。</p><h3>携程 · 旅游内容生产</h3><p>我参与攻略路线校验、酒店素材召回和生图重试，用分镜快照让失败的镜头可以单独续跑。视频生成成功率达到 96%，算力消耗降低了 35%。</p><hr><p>本站为个人作品演示，使用本地模拟数据，不连接企业系统。项目指标来自个人简历。</p></article>` : `<div class="panels"><article><div class="row"><h3>场景演示</h3><div class="space"></div>${p ? "" : `<div class="tabs">${["全部", "得物", "携程"].map((s, i) => `<button data-f="${i - 1}">${s}</button>`).join("")}</div>`}</div><div id="list"></div></article><article id="metrics"></article></div>`}
</main></section>`;
  if (!about) {
    list(k);
    metrics();
    if (p)
      $(".hero").onclick = (e) => {
        e.preventDefault();
        demo(k ? 3 : 0);
      };
  }
  $("#menu").onclick = () => document.body.classList.toggle("toggle");
}
function list(k) {
  document
    .querySelectorAll("[data-f]")
    .forEach((b) => b.classList.toggle("active", +b.dataset.f === k));
  $("#list").innerHTML = scenes
    .map(([ic, t, d], i) => {
      let j = +(i >= 3);
      return k >= 0 && k !== j
        ? ""
        : `<button class="item ${projects[j][4]}" data-i="${i}"><b>${I(ic)}</b><div>${t}<em>${d}</em></div><div class="space"></div><small>${projects[j][0]}</small>${I("chevron-right")}</button>`;
    })
    .join("");
}
function metrics() {
  $("#metrics").innerHTML =
    `<div class="row"><h3>优化成效</h3><div class="space"></div>${location.hash ? projects[metric][0] : '<div class="tabs"><button data-m="0">得物</button><button data-m="1">携程</button></div>'}</div><p>●　优化前　　 <strong>●　优化后</strong></p>${stats[
      metric
    ]
      .map(([t, a, b]) => {
        const values = [a.replace("约 ", ""), b].map(parseFloat);
        return `<h4>${t}</h4>${[a, b].map((v, i) => `<div class="bar"><div><i style="width:${(values[i] / Math.max(...values)) * 100}%"></i></div>${v}</div>`).join("")}`;
      })
      .join(
        "",
      )}<em>数据来源 · 个人简历${metric ? "，生图对比首次与重试后" : "，Token 以优化前为 100%"}</em>`;
  document
    .querySelectorAll("[data-m]")
    .forEach((b) => b.classList.toggle("active", +b.dataset.m === metric));
}
function demo(i, n = 0) {
  const [ic, t, d, desc, choices, results] = scenes[i],
    dlg = $("dialog");
  const next = {
    0: n === 1 ? "补齐本周订单" : null,
    2: ["中止任务", "从检查点续跑"][n],
    3: n === 0 ? "调整到达时间" : null,
    4: n === 0 ? "仅重试失败分镜" : null,
  }[i];
  dlg.innerHTML = `<div class="row"><h2>${t}</h2><div class="space"></div><button aria-label="关闭" onclick="this.closest('dialog').close()">${I("x")}</button></div><p>${desc}</p><div class="tabs">${choices.map((v, j) => `<button class="${j === n ? "active" : ""}" onclick="demo(${i},${j})">${v}</button>`).join("")}</div><div class="output">${results[
    n
  ]
    .split("|")
    .map((v, j) => `<p>0${j + 1}　${v}</p>`)
    .join(
      "",
    )}</div><div class="row"><em>本地模拟数据</em><div class="space"></div><button class="primary" onclick="demo(${i},${next && i ? n + 1 : 0})">${next || "重置演示"}</button></div>`;
  if (!dlg.open) dlg.showModal();
}
document.onclick = (e) => {
  let b = e.target.closest("button");
  if (!b) return;
  let { i, f, m } = b.dataset;
  if (i != null) demo(+i);
  if (f != null) list(+f);
  if (m != null) {
    metric = +m;
    metrics();
  }
};
window.onhashchange = () => {
  document.body.classList.remove("toggle");
  render();
  scrollTo(0, 0);
};
if (mobile) document.body.classList.add("mobile");
render();
