const photos = [
  "/photos/1470770841072-f978cf4d019e.jpg",
  "/photos/1533089860892-a7c6f0a88666.jpg",
  "/photos/1542314831-068cd1dbfeeb.jpg",
  "/photos/1564501049412-61c2a3083791.jpg",
  "/photos/1566073771259-6a8506099945.jpg",
  "/photos/1611892440504-42a792e24d32.jpg",
];
const routes = [
  "report",
  "memory",
  "trace",
  "guide",
  "video",
  "assets",
  "queue",
  "inbox",
  "tasks",
];
const key = "zf:studio-v2";
const empty = () => ({
  reach: 100,
  buy: 12,
  source: 1,
  pref: "表格",
  mem: [],
  trace: 0,
  arrival: "09:45",
  theme: 0,
  photo: 0,
  video: 0,
  timeout: true,
  dirty: [],
  reused: [],
  script: [
    "清晨的湖畔，开启度假时光",
    "推开房门，阳光洒进客房",
    "一份热早餐，慢慢享用",
  ],
  queue: [0, 0],
  chats: [
    { title: "本周运营复盘", messages: ["本周转化率是多少？"] },
    { title: "订单同步排障", messages: ["帮我检查订单同步超时"] },
    { title: "我的周报偏好", messages: ["周报格式是什么？"] },
  ],
  chat: 0,
  log: [],
});
let state = empty(),
  page = -1,
  taskFilter = 0,
  notice = "",
  storageOK = true;
try {
  state = JSON.parse(localStorage.getItem(key)) || state;
} catch {
  storageOK = false;
}
Ctrip.restore(state);
function taskPlan() {
  if (!state.plan) {
    state.plan = Dewu.start();
    if (state.trace) state.plan = Dewu.advance(state.plan, "stop");
    if (state.trace === 2) state.plan = Dewu.advance(Dewu.advance(state.plan, "resume"), "finish");
  }
  return state.plan;
}
function setPreference(text) {
  const result = Dewu.preference(state.pref,text);
  state.pref = result.value;
  state.mem.unshift(result.note);
  state.mem.length = Math.min(30,state.mem.length);
  return result.note;
}
const safe = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const button = (t, cmd, cls = "action") =>
  `<button class="${cls}" data-act="${cmd}">${t}</button>`;
const jump = (i, t) =>
  `<a class="jump" href="#${routes[i]}">${t} ${I("arrow-right")}</a>`;
const titles = () => [...scenes.map((s) => s[1]), "会话收件箱", "任务中心"];
const choices = (labels, cmd, value) =>
  `<div class="selects">${labels.map((t, j) => button(t, cmd + " " + j, j === value ? "chosen" : "")).join("")}</div>`;
const field = (text, name, val, attrs = "") =>
  `<label>${text}<input required name="${name}" value="${safe(val)}" ${attrs}></label>`;
const submit = (text) =>
  `<button class="action" type="submit">${text}</button>`;
const form = (cmd, content) => `<form data-form="${cmd}">${content}</form>`;
const panel = (title, body) => `<article><h3>${title}</h3>${body}</article>`;
const badge = (t) =>
  `<span class="badge ${/待|失败|冲突|暂停|限流|超时/.test(t) ? "warn" : ""}">${t}</span>`;
const timeline = (items) =>
  `<div class="timeline">${items.map((v, i) => `<div><b>${i + 1}</b><span>${v}</span></div>`).join("")}</div>`;
const photoNames = [
  "湖畔晨光",
  "双人早餐",
  "泳池夜景",
  "亲子泳池",
  "水上别墅",
  "暖阳客房",
];
const imageCard = (i, t) =>
  `<figure><img src="${photos[i]}" alt="${photoNames[i]}"><figcaption>${t}</figcaption></figure>`;
function save(msg) {
  if (msg) {
    state.log.unshift({
      page,
      text: msg,
      time: new Date().toLocaleString("zh-CN", { hour12: false }),
    });
    state.log.length = Math.min(80, state.log.length);
  }
  try {
    localStorage.setItem(key, JSON.stringify(state));
  } catch {
    storageOK = false;
  }
  notice = msg || "";
  draw();
}
function mountStudio() {
  page = about ? -1 : routes.indexOf(location.hash.slice(1));
  $("#menu").onclick = () => document.body.classList.toggle("toggle");
  $("nav a").insertAdjacentHTML(
    "afterend",
    button(I("messages-square") + "会话收件箱", "go 7", "") +
      button(I("list-checks") + "任务中心", "go 8", ""),
  );
  if (page < 0) {
    if (!about)
      $(".cards").insertAdjacentHTML(
        "afterend",
        `<div class="shortcuts">${jump(7, I("messages-square") + "会话收件箱")}${jump(8, I("list-checks") + "任务中心")}${jump(4, I("clapperboard") + "视频工作区")}</div>`,
      );
    return false;
  }
  notice = "";
  taskFilter = 0;
  $("nav a").classList.remove("on");
  document
    .querySelector(
      'nav [data-i="' + page + '"],nav [data-act="go ' + page + '"]',
    )
    .classList.add("on");
  document.title = titles()[page] + " · zf";
  $("header").childNodes.forEach((n) => {
    if (n.nodeType === 3 && n.textContent.includes("工作台概览"))
      n.textContent =
        page === 8 ? "任务中心" : page < 3 || page === 7 ? "得物" : "携程";
  });
  $("main").className = "studio";
  draw();
  return true;
}
function reportSummary() {
  const s = state;
  const result = Dewu.weekly(s.reach,s.source===1 ? null : s.buy, "current", s.source===3 ? "previous" : "current");
  if (result.status === "waiting") return "ERP 订单未到，转化率待补。";
  if (result.status === "stale") return "订单来自上周，已暂停本周汇总。";
  if (!s.reach) return "本周触达 0 人，转化率不适用。";
  return `本周触达 ${s.reach} 人，成交 ${s.buy} 人，转化率 ${result.rate}。`;
}
function statuses() {
  const s = state;
  return [
    [1, 3].includes(s.source) ? "待补齐" : "已完成",
    "已保存",
    ["执行中", "已暂停", "已完成"][s.trace],
    s.arrival < "10:15" ? "时间冲突" : "已通过",
    [s.dirty?.length ? "待生成" : "分镜失败", "待审核", "已通过"][s.video],
    "已选用",
    s.queue.every((x) => x === 2) ? "已完成" : "待处理",
  ];
}
function draw() {
  const s = state,
    names = titles(),
    status = statuses(),
    parent = page === 8 ? "" : page < 3 || page === 7 ? "dewu" : "ctrip";
  const views = [
    report,
    memory,
    trace,
    guide,
    video,
    assets,
    queue,
    inbox,
    tasks,
  ];
  const log = s.log.filter((x) => page === 8 || x.page === page);
  $("main").innerHTML =
    `<div class="trail"><a href="${parent ? "#" + parent : mobile ? "/mobile" : "/"}">${I("arrow-left")} ${parent === "dewu" ? "多智能体平台" : parent ? "AIGC 营销平台" : "工作台概览"}</a> / ${names[page]}</div>
 <div class="row wrap"><h1>${names[page]}</h1>${page < 7 ? badge(status[page]) : ""}<div class="space"></div>${page !== 8 ? jump(8, "任务中心") : button("重置全部演示", "reset", "outline")}</div>
 <p>${scenes[page]?.[3] || (page === 7 ? "输入周报、记忆或排障问题，查看关联任务。也可以请助手起草一段酒店推广文案。" : "跟踪两个项目的处理进度，点击任务返回对应步骤。")}</p>
 ${!storageOK ? "<p>浏览器禁用了本地存储，刷新后进度将丢失。</p>" : ""}
 ${notice ? `<div class="note" role="status">${safe(notice)}</div>` : ""}
 <div class="workspace">${views[page]()}</div>
 <details class="logs" ${page === 8 ? "open" : ""}><summary>操作记录 · ${log.length}</summary>${log.map((x) => `<div><time>${safe(x.time)}</time>　${names[x.page]}　${safe(x.text)}</div>`).join("") || "<em>完成操作后，记录会显示在这里。</em>"}</details>
 <em>演示数据 · 进度保存在当前浏览器中</em>`;
  const stream = $(".stream");
  if (stream && requests.get(s.chats[s.chat])?.busy)
    document
      .querySelectorAll(
        'form[data-form="ask"] input,[data-act^="ask "],[data-act^="mode "]',
      )
      .forEach((b) => (b.disabled = true));
  if (stream) stream.scrollTop = stream.scrollHeight;
}
function report() {
  const s = state,
    ready = ![1, 3].includes(s.source);
  return (
    panel(
      "01　数据源与统计周期",
      choices(
        ["本周订单", "订单未到", "零成交", "上周订单", "无人触达"],
        "source",
        s.source,
      ) +
        form(
          "report",
          field(
            "CRM 触达人数",
            "reach",
            s.reach,
            'type="number" min="0" max="9999999"',
          ) +
            field(
              "ERP 本周成交人数",
              "buy",
              s.buy,
              'type="number" min="0" max="9999999"',
            ) +
            submit(ready ? "重新计算周报" : "补齐本周订单"),
        ),
    ) +
    panel(
      "02　运营周报 · " + s.pref,
      timeline([
        "CRM · 触达 " + s.reach + " 人",
        ready
          ? "ERP · 成交 " + s.buy + " 人"
          : s.source === 1
            ? "ERP · 等待本周数据"
            : "ERP · 周期不匹配",
        "BI · " + reportSummary(),
      ]) +
        `<div class="wrap row">${ready ? button("下载周报", "export") : badge("已保存 CRM 检查点")}${jump(1, "调整偏好")}</div>`,
    )
  );
}
function memory() {
  const s = state;
  return (
    panel(
      "当前记忆",
      `<div class="big">周报使用${s.pref}</div><p>来自运营周报会话 · 长期偏好</p>${form("memory",field("输入偏好，例如「以后周报用列表」","pref","","maxlength=60")+submit("检查并写入"))}${["周报使用" + s.pref, "用" + s.pref + "展示周报", "周报改用" + (s.pref === "列表" ? "表格" : "列表")].map((t, i) => button(t + "　→", "mem " + i, "outline wide")).join("")}${jump(0, "查看关联周报")}`,
    ) +
    panel(
      "写入决策",
      timeline(
        s.mem.length
          ? s.mem.slice(0, 6)
          : [
              "等待候选偏好",
              "检查文本与相似度",
              "冲突时先写入新偏好，再移除旧值",
            ],
      ),
    )
  );
}
function trace() {
  const n = state.trace;
  return (
    panel(
      "排障计划 · 订单同步超时",
      timeline([
        "知识库检索 · " + (n === 2 ? "复用检查点" : "已完成"),
        ["日志检索 · 执行中", "日志检索 · 已中止", "日志检索 · 已恢复并完成"][
          n
        ],
        n === 2
          ? "主回复 · 上游批次超时，建议核对同步时间。"
          : "主回复 · 等待日志结果",
      ]) + button(["中止任务", "从检查点续跑", "重新运行"][n], "trace"),
    ) +
    panel(
      "任务事件 · 第 " + taskPlan().id + " 次执行",
      `<pre>${taskPlan().events.map((v,i)=>String(i+1).padStart(2,"0")+"  "+safe(v)).join("\n")}</pre>${jump(7,"返回会话")}`,
    )
  );
}
function guide() {
  const s = state;
  return (
    panel(
      "杭州半日游 · 行程编辑",
      form(
        "arrival",
        field("良渚博物院到达时间", "time", s.arrival, 'type="time"') +
          submit("校验行程"),
      ) +
        choices(
          ["紧凑行程", "宽松行程"],
          "plan",
          s.arrival === "09:45" ? 0 : s.arrival === "10:30" ? 1 : -1,
        ),
    ) +
    panel(
      "跨页校验",
      timeline([
        "第 1 页 · 09:30 离开西湖",
        "模拟车程 45 分钟，最早 10:15 到达",
        "第 2 页 · " + s.arrival + " 到达良渚博物院",
      ]) +
        (s.arrival < "10:15"
          ? button("调整到达时间", "plan 1")
          : badge("两页行程已同步")),
    )
  );
}
function video() {
  const s = state;
  return (
    `<article class="span"><div class="row wrap"><h3>湖畔假日酒店 · 15 秒短片</h3><div class="space"></div>${jump(5, "更换首镜素材")}</div>${form("script", `<div class="gallery">${[s.photo, 5, 1].map((id, j) => `<div>${imageCard(id, `0${j + 1}　${photoNames[id]} ${badge(s.dirty?.includes(j) ? "待生成" : j === 2 && s.timeout !== false ? "生成超时" : s.reused?.includes(j) ? "已复用" : "已完成")}`)}${field(j * 5 + " – " + (j + 1) * 5 + " 秒 · 旁白", "line" + j, s.script[j], 'maxlength="60"')}</div>`).join("")}</div>` + submit("保存分镜修改"))}</article>` +
    panel(
      "生成与审核",
      `<p>${s.dirty?.length ? "仅重做有修改或失败的分镜，保留其他结果。" : ["早餐镜头超时，前两段已保存。", "全部分镜就绪，等待审核。", "审核已通过，分镜清单可供下载。"][s.video]}</p><div class="row wrap">${s.video === 2 ? button("下载分镜清单", "story")+button("下载 SRT 字幕","srt","outline") : s.video === 1 ? button("审核通过", "approve") : button(s.dirty?.length ? "生成待处理分镜" : "仅重试失败分镜", "retry")}${s.video === 1 ? button("退回早餐镜头", "reject", "outline") : ""}${button("模拟第三镜超时", "fail", "outline")}</div>`,
    ) +
    panel(
      "任务快照",
      timeline([
        "规划 Agent · 已拆分为 3 个分镜",
        "生成 Agent · " + (3 - pending().length) + " / 3 已完成",
        s.video === 2
          ? "审核完成，未对外发布"
          : s.video
            ? "等待人工审核"
            : "等待续跑",
      ]),
    )
  );
}
function pending() {
  return Ctrip.pending(state);
}
function assets() {
  const s = state;
  const results = Ctrip.rank(s.theme,s.query || "");
  const search = form("find",`<input type="search" name="query" maxlength="40" aria-label="搜索素材" placeholder="搜索素材，如 泳池 夜景" value="${safe(s.query||"")}">`+submit("搜索素材")) + (s.query?button("清空筛选","clearQuery","outline"):"");
  return `<article class="span"><div class="row wrap">${choices(["湖景", "早餐", "亲子"], "theme", s.theme)}<div class="space"></div>${jump(4, "查看视频分镜")}</div><p>当前首镜 · ${photoNames[s.photo]}　选择新素材后需重新生成首镜。</p>${search}${results.length?"":"<p>没有匹配的素材，请更换关键词。</p>"}<div class="gallery">${results
    .map(
      ({ i, n }) =>
        `<div>${imageCard(i, photoNames[i] + "　" + n + " 分")}${button(s.photo === i ? "✓ 已选用" : "用作首镜", "photo " + i, s.photo === i ? "action" : "outline")}</div>`,
    )
    .join("")}</div></article>`;
}
function queue() {
  return state.queue
    .map((n, i) =>
      panel(
        i ? "批量队列 · 封面 B" : "实时队列 · 封面 A",
        imageCard(i ? 4 : 0, n === 2 ? "封面已就绪" : "输入素材") +
          timeline([
            i ? "上游请求超时" : "上游触发限流",
            ...(n
              ? [i ? "按原任务编号查询结果" : "退避 1 秒后重试，仍限流"]
              : []),
            ...(n === 2
              ? [
                  i
                    ? "已找到原结果，无需再扣额度"
                    : "退避 2 秒后重试成功，保存一张封面",
                ]
              : []),
          ]) +
          button(
            (i
              ? ["核对原任务", "复用原结果", "重新模拟"]
              : ["首次重试", "再次重试", "重新模拟"])[n],
            "queue " + i,
          ),
      ),
    )
    .join("");
}
function reply(q) {
  if (/格式|记忆|偏好/.test(q))
    return ["当前偏好为周报使用" + state.pref + "。", 1];
  if (/订单同步|排障|超时|日志/.test(q))
    return [
      ["正在检索日志。", "已暂停，检查点已保存。", "日志显示上游批次超时。"][
        state.trace
      ],
      2,
    ];
  if (/周报|转化|成交|触达/.test(q)) return [reportSummary(), 0];
  return [
    "我可以查询本周转化率、周报偏好或订单同步排障进度。请试试下方快捷问题。",
    -1,
  ];
}
function inbox() {
  const s = state,
    chat = s.chats[s.chat];
  return (
    panel(
      "我的会话",
      button("+ 新建会话", "new", "outline wide") +
        '<input placeholder="搜索会话" aria-label="搜索会话" data-search>' +
        s.chats
          .map((c, i) =>
            button(
              I("messages-square") + safe(c.title),
              "chat " + i,
              "thread " + (s.chat === i ? "chosen" : ""),
            ),
          )
          .join("") +
        '<em id="empty" hidden>没有匹配的会话</em>',
    ) +
    panel(
      safe(chat.title),
      modeBar(chat) +
        `<div class="stream">${
          chat.messages
            .map((m) => {
              const [answer, i] = typeof m === "string" ? reply(m) : m.answer;
              return `<div class="mine">${safe(m.q || m)}</div><div class="assistant"><b>${m.ai ? "DeepSeek · Flash" : "zf 助手 · 本地"}</b><br><span class="answer">${safe(answer)}</span>${i >= 0 ? jump(i, titles()[i]) : ""}</div>`;
            })
            .join("") || "<p>选择快捷问题，或输入你想查询的内容。</p>"
        }${pendingView(chat)}</div><div class="row wrap">${["本周转化率", "周报偏好", "订单同步排障"].map((t, i) => button(t, "ask " + i, "outline")).join("")}</div>${form("ask", '<input name="q" required maxlength="300" placeholder="输入问题…" aria-label="输入问题">' + (requests.get(chat)?.busy ? '<button class="action" disabled>生成中</button>' : submit("发送")))}`,
    )
  );
}
function tasks() {
  const rows = statuses().map((t, i) => ({
    i,
    t,
    open: /待|冲突|执行|暂停|失败/.test(t),
  }));
  const n = rows.filter((r) => r.open).length;
  return `<article class="span">${choices(["全部 7", "进行中及待处理 " + n, "已完成 " + (7 - n)], "filter", taskFilter)}${
    rows
      .filter((r) => !taskFilter || r.open === (taskFilter === 1))
      .map(
        ({ t, i }) =>
          `<a href="#${routes[i]}" class="task">${I(scenes[i][0])}<div>${titles()[i]}<em>${i < 3 ? "得物" : "携程"} · ${safe(state.log.find((x) => x.page === i)?.text || scenes[i][2])}</em></div><div class="space"></div>${badge(t)}${I("chevron-right")}</a>`,
      )
      .join("") || "<p>此分类下没有任务。</p>"
  }</article>`;
}
function download(name, text, extension=".txt") {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([text], { type: "text/plain;charset=utf-8" }),
  );
  a.download = name + extension;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const localServer =
  location.protocol === "http:" &&
  ["localhost", "127.0.0.1"].includes(location.hostname) &&
  !location.pathname.endsWith(".html");
let online =
  localServer && new URLSearchParams(location.search).get("deepseek") === "1";
const requests = new WeakMap();
function modeBar(chat) {
  if (!localServer)
    return "<em>本地规则演示 · DeepSeek 对话版可从项目源码页下载</em>";
  return (
    choices(["本地演示", "DeepSeek"], "mode", Number(online)) +
    (online
      ? "<em>发送时会将问题、本会话最近 3 轮 AI 对话、周报摘要和任务状态提交给 DeepSeek，按账户用量计费。请勿输入敏感信息。</em>"
      : "<em>当前使用本地预设回答，无需 API Key。</em>")
  );
}
function pendingView(chat) {
  const r = requests.get(chat);
  if (!r) return "";
  return (
    '<div class="mine">' +
    safe(r.q) +
    '</div><div class="assistant" role="status">' +
    (r.error
      ? safe(r.error) + button("重新发送", "retryChat", "outline")
      : "DeepSeek 正在生成回复…") +
    "</div>"
  );
}
async function ask(q) {
  q = q.trim();
  const chat = state.chats[state.chat];
  if (!q || requests.get(chat)?.busy) return;
  if (!chat.messages.length) chat.title = q.slice(0, 15);
  if (!online) {
    requests.delete(chat);
    chat.messages.push({ q, answer: reply(q) });
    save("已收到本地回复");
    return;
  }
  const turns = chat.messages
    .filter((m) => m.ai)
    .slice(-3)
    .flatMap((m) => [m.q, m.answer[0].slice(0, 2500)]);
  const snapshot = [
    reportSummary(),
    "周报格式：" + state.pref,
    ...statuses().map((t, i) => titles()[i] + "：" + t),
  ].join("\n");
  const request = { q, busy: true };
  requests.set(chat, request);
  const linkIndex = reply(q)[1];
  notice = "";
  draw();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 42000);
  try {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ turns: [...turns, q], snapshot }),
      signal: ctrl.signal,
    });
    const data = await res.json();
    if (!res.ok || !data.answer) {
      request.error = data.error || "请求失败，请检查本地服务。";
      return;
    }
    chat.messages.push({ q, answer: [data.answer, linkIndex], ai: true });
    requests.delete(chat);
    if (state.chats.includes(chat)) {
      try {
        localStorage.setItem(key, JSON.stringify(state));
      } catch {
        storageOK = false;
      }
    }
  } catch {
    request.error = ctrl.signal.aborted
      ? "请求超时，请重试。"
      : "连接失败，请确认已启动 DeepSeek 本地服务。";
  } finally {
    request.busy = false;
    clearTimeout(timer);
    if (page === 7 && state.chats[state.chat] === chat) draw();
  }
}
document.addEventListener("submit", (e) => {
  const f = e.target,
    s = state;
  if (!f.dataset.form) return;
  e.preventDefault();
  const d = Object.fromEntries(new FormData(f));
  switch (f.dataset.form) {
    case "memory":
      save(setPreference(d.pref));
      break;
    case "find":
      s.query=d.query.trim();
      draw();
      break;
    case "report":
      if (+d.buy > +d.reach) {
        f.elements.buy.setCustomValidity("成交人数不能超过触达人数");
        f.reportValidity();
        return;
      }
      Object.assign(s, {
        reach: +d.reach,
        buy: +d.buy,
        source: !+d.reach ? 4 : !+d.buy ? 2 : 0,
      });
      save(reportSummary());
      break;
    case "arrival":
      s.arrival = d.time;
      save("校验结果 · " + statuses()[3]);
      break;
    case "script": {
      const changed = s.script
        .map((v, i) => (v !== d["line" + i] ? i : -1))
        .filter((i) => i >= 0);
      if (changed.length) {
        s.script = Object.values(d);
        Ctrip.edit(s);
      }
      save(
        changed.length
          ? "修改已保存，待生成 " + pending().length + " 个镜头"
          : "分镜内容未变",
      );
      break;
    }
    case "ask":
      ask(d.q);
      break;
  }
});
document.addEventListener("input", (e) => {
  const f = e.target;
  if (f.form?.dataset.form === "report")
    f.form.elements.buy.setCustomValidity("");
  if (!f.hasAttribute("data-search")) return;
  let count = 0;
  document.querySelectorAll(".thread").forEach((b) => {
    b.hidden = !b.textContent.includes(f.value.trim());
    if (!b.hidden) count++;
  });
  $("#empty").hidden = !!count;
});
document.addEventListener("click", (e) => {
  const cmd = e.target.closest("[data-act]")?.dataset.act;
  if (!cmd) return;
  const [op, arg] = cmd.split(" "),
    i = +arg,
    s = state;
  let msg = "";
  switch (op) {
    case "mode":
      online = localServer && i === 1;
      if (!online) requests.delete(s.chats[s.chat]);
      draw();
      return;
    case "retryChat":
      ask(requests.get(s.chats[s.chat]).q);
      return;
    case "go":
      demo(i);
      return;
    case "new":
      s.chats.unshift({ title: "新会话", messages: [] });
      s.chat = 0;
      break;
    case "chat":
      s.chat = i;
      break;
    case "ask":
      ask(["本周转化率", "周报偏好", "订单同步排障"][i]);
      return;
    case "source":
      s.source = i;
      s.reach = i === 4 ? 0 : 100;
      s.buy = i === 2 || i === 4 ? 0 : 12;
      msg = reportSummary();
      break;
    case "export":
      download(
        "本周运营周报",
        s.pref === "表格"
          ? `触达人数\t成交人数\t转化率\n${s.reach}\t${s.buy}\t${s.reach ? ((s.buy / s.reach) * 100).toFixed(1) + "%" : "不适用"}`
          : reportSummary().replaceAll("，", "\n"),
      );
      return;
    case "mem":
      msg = setPreference(["周报使用"+s.pref, "用"+s.pref+"展示周报", "周报改用"+(s.pref==="列表"?"表格":"列表")][i]);
      break;
    case "trace": {
      const plan = taskPlan();
      s.plan = Dewu.advance(plan, {running:"stop",paused:"resume",done:"restart"}[plan.phase]);
      if(plan.phase==="paused") s.plan = Dewu.advance(s.plan,"finish");
      s.trace = {running:0,paused:1,done:2}[s.plan.phase];
      msg = s.plan.events.at(-1);
      break;
    }
    case "clearQuery":
      s.query="";
      draw();
      return;
    case "plan":
      s.arrival = i ? "10:30" : "09:45";
      msg = "到达时间已调整为 " + s.arrival;
      break;
    case "theme":
      s.theme = i;
      break;
    case "photo":
      if (i === s.photo) return;
      s.photo = i;
      Ctrip.edit(s);
      msg = "首镜已更换为「" + photoNames[i] + "」";
      break;
    case "retry": {
      const changed = Ctrip.retry(s);
      msg = "生成 " + changed.length + " 镜，复用 " + s.reused.length + " 镜，已送审";
      break;
    }
    case "srt":
      if(s.video===2) download("酒店短片",Ctrip.subtitles(s.script),".srt");
      return;
    case "approve":
      s.video = 2;
      msg = "审核已通过，仅保存在本地";
      break;
    case "reject":
    case "fail":
      s.video = 0;
      s.timeout = true;
      msg = op === "reject" ? "第三镜已退回" : "模拟第三镜超时";
      break;
    case "story":
      download(
        "酒店分镜",
        s.script
          .map(
            (v, j) =>
              `${j * 5}–${(j + 1) * 5}s　${photoNames[[s.photo, 5, 1][j]]}　${v}`,
          )
          .join("\n"),
      );
      return;
    case "queue":
      s.queue[i] = (s.queue[i] + 1) % 3;
      msg =
        (i ? "批量队列" : "实时队列") +
        ["已重置", "已执行第一步", "处理完成"][s.queue[i]];
      break;
    case "filter":
      taskFilter = i;
      draw();
      return;
    case "reset":
      if (!confirm("清除当前浏览器内的全部演示记录、会话及分镜修改？")) return;
      state = empty();
      Ctrip.restore(state);
      taskFilter = 0;
      break;
  }
  save(msg);
});
