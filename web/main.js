const $ = (q) => document.querySelector(q);
const esc = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const view = $("#view");
const sections = [
  "运营周报",
  "酒店短片",
  "任务记录",
  "知识记忆",
  "旅游攻略",
  "执行记录",
];
let data,
  tab = 0,
  poll,
  timer,
  images = [0, 5, 1],
  version = 0;
function notice(text, ok = false) {
  clearTimeout(timer);
  $("#notice").className = ok ? "ok" : "";
  $("#notice").textContent = text;
  if (ok) timer = setTimeout(() => notice(""), 4000);
}
async function api(path, body) {
  const res = await fetch(
    "/api/" + path,
    body === undefined
      ? {}
      : {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-ZF": "studio" },
          body: JSON.stringify(body),
        },
  );
  const obj = await res.json();
  if (!res.ok) {
    if (res.status === 401 && data) {
      data = null;
      await login();
    }
    throw Error(
      typeof obj.detail === "string" ? obj.detail : "请检查输入格式和长度",
    );
  }
  return obj;
}
function button(text, action, cls = "quiet") {
  return `<button type="button" class="${cls}" data-do="${action}">${text}</button>`;
}
async function login(register = false) {
  stream?.close();
  channelId = 0;
  images = [0, 5, 1];
  results = [];
  clearTimeout(poll);
  version++;
  $("#who").innerHTML = "";
  $("#tabs").innerHTML = "";
  const health = await api("health");
  view.innerHTML = `<div class="grid welcome"><div class="cover"><small>ZF　/　AI WORKSPACE</small>
 <h1>从一周的订单，<br>到十五秒的旅程。</h1>
 <p>核对运营数据，整理周报，或用三张照片制作酒店短片。</p>
 <img src="/dewu.svg" alt=""><img src="/ctrip.svg" alt="">
 <div class="row block"><a href="/index.html">免登录体验演示 →</a></div></div>
 <article><h2>${register ? "创建个人工作区" : "登录工作台"}</h2>
 <p>周报、对话和视频任务按账号保存。</p>
 <form id="auth" data-mode="${register ? "register" : "login"}">
 <label>用户名<input name="name" required minlength="2" maxlength="32" autocomplete="username" placeholder="2–32 个文字、数字、下划线或连字符"></label>
 <label>密码<input type="password" name="password" required minlength="8" maxlength="128" autocomplete="${register ? "new-password" : "current-password"}" placeholder="至少 8 位"></label>
 ${register && health.requireInvite ? '<label>邀请码<input name="invite" required type="password"></label>' : ""}
 <button>${register ? "注册并进入" : "登录"}</button></form>
 ${button(register ? "已有账号，返回登录" : "首次使用，创建账号", register ? "login" : "register")}</article></div>`;
}
function header() {
  $("#tabs").innerHTML = sections
    .map((t, i) => button(t, "tab " + i, i === tab ? "active" : ""))
    .join("");
  $("#who").innerHTML = esc(data.user.name) + button("退出", "logout");
}
function currentWeek() {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + 4 - (d.getDay() || 7));
  const year = d.getFullYear(),
    n = Math.floor((d - new Date(year, 0, 1)) / 604800000) + 1;
  return year + "-W" + String(n).padStart(2, "0");
}
function reports() {
  return `<h1>运营周报</h1><p>得物 · 企业助手　/　按周核对触达与成交数据，订单未同步时可先保存触达人数。</p>
 <div class="grid"><article><h2>录入本周数据</h2><form id="report">
 <label>统计周<input type="week" name="week" value="${currentWeek()}" required></label>
 <div class="row"><label>触达人数<input type="number" min="0" max="99999999" name="reach" placeholder="100" required></label>
 <label>成交人数<input type="number" min="0" name="orders" placeholder="留空代表待补"></label></div>
 <button>保存周报</button></form><small>相同周次会更新已有记录。确认无人购买时请填 0。</small></article>
 <article><div class="row"><h2>最近 52 周</h2><div class="right">${button("导出 CSV", "csv")}</div></div>
 <div class="scroll"><table><thead><tr><th>周次</th><th>触达</th><th>成交</th><th>转化率</th><th></th></tr></thead><tbody>
 ${data.reports.map((r, i) => `<tr><td>${r.week}</td><td>${r.reach}</td><td>${r.orders ?? "—"}</td><td><span class="badge">${r.rate}</span></td><td>${button("编辑", "edit " + i)}</td></tr>`).join("")}</tbody></table></div>
 ${data.reports.length ? "" : '<p class="hint">还没有周报。保存第一周数据后，转化率将在这里显示。</p>'}</article></div>
 ${importForm()}<article class="block"><div class="row"><h2>周报助手</h2><div class="right">长期偏好　${["表格", "列表"].map((v) => button(v, "style " + v, v === data.user.preference ? "" : "quiet")).join(" ")}</div></div>
 ${bar()}<div id="messages">${data.messages.map((m) => `<small>${esc(m.model)}　·　${esc(m.question)}</small><div class="answer">${esc(m.answer)}</div>`).join("")}</div>
 <form id="question"><div class="row"><label>处理方式<select name="model"><option>本地汇总</option>${data.ai ? "<option>DeepSeek</option>" : ""}</select></label>
 <label style="flex:4">周报请求<input name="question" value="请总结最近四周的转化表现，标出缺失数据" required maxlength="300"></label><button>生成周报</button></div></form>
 <small>本地汇总按偏好列出最近四周数据。${data.ai ? "选择 DeepSeek 将发送问题、四周数据、召回记录和最近三轮 AI 对话，并按用量计费。" : "管理员配置 DeepSeek 后可使用 AI 分析。"}</small></article>`;
}
function video(job) {
  images = job ? job.shots.map((s) => s.image) : [0, 5, 1];
  const lines = job
    ? job.shots.map((s) => s.text)
    : [
        "湖面映着第一缕晨光",
        "推开窗，享受安静的午后",
        "用一份双人早餐开启假期",
      ];
  return `<h1>酒店短片</h1><p>携程 · 内容制作　/　三个 5 秒镜头，输出 720p MP4 和 SRT 字幕。仅使用素材库图片，成片无声。</p>
 <article><form id="story"><label>短片名称<input name="title" maxlength="60" required value="${esc(job?.title || "湖畔假日酒店")}"></label>
 <div class="shots">${images.map((id, i) => `<label>镜头 0${i + 1}　·　${i * 5}–${i * 5 + 5} 秒<img id="shot${i}" src="${img(id)}" alt=""><input name="line${i}" required maxlength="80" value="${esc(lines[i])}"></label>`).join("")}</div>
 <div class="row"><button>提交合成任务</button>${button("本地分镜草稿", "draft 0")}${data.ai ? button("DeepSeek 写分镜", "draft 1") : ""}</div><small>生成草稿将替换三条字幕，可继续手动修改。${data.ai ? "使用 DeepSeek 会发送标题、素材名称和标签，按用量计费。" : ""}</small></form></article>
 ${mediaForm()}<article><div class="row"><h2>素材库</h2><label>替换位置<select id="target"><option value="0">镜头 01</option><option value="1">镜头 02</option><option value="2">镜头 03</option></select></label>
 <label>主题<select id="theme"><option>湖景</option><option>早餐</option><option>亲子</option></select></label><label>搜索<input type="search" id="query" placeholder="泳池 夜景"></label></div><div id="gallery" class="gallery"></div></article>`;
}
function gallery() {
  return assetSearch();
}
const statusNames = {
  queued: "排队中",
  running: "合成中",
  done: "已完成",
  failed: "失败",
  cancelled: "已中止",
};
function jobs() {
  return (
    data.jobs
      .map((j, i) => {
        const path = "/api/jobs/" + j.id + "/";
        return `<div class="job"><div class="row"><strong>${esc(j.title)}</strong><span class="badge">${statusNames[j.status]}</span>
  <small>${new Date(j.created * 1000).toLocaleString("zh-CN")}</small><div class="right row">
  ${j.status === "done" ? `${button("播放", "play " + i)}<a download="hotel.mp4" href="${path}movie.mp4">下载 MP4</a><a download="hotel.srt" href="${path}subtitles.srt">字幕</a>` : ["queued", "running"].includes(j.status) ? button("中止", "cancel " + i) : button("续跑", "resume " + i)}
  ${button("复制编辑", "copy " + i)}</div></div>
  <div class="line"><span style="display:block;width:${(j.progress / 3) * 100}%"></span></div><small>画面 ${j.progress}/3　复用 ${j.reused} 段　${esc(j.error)}</small></div>`;
      })
      .join("") ||
    '<p class="hint">还没有视频任务。打开酒店短片，选择素材后提交合成。</p>'
  );
}
function watch() {
  clearTimeout(poll);
  const expected = version;
  if (data.jobs.some((j) => ["queued", "running"].includes(j.status)))
    poll = setTimeout(async () => {
      try {
        const fresh = await api("workspace?channel=" + channelId);
        if (version !== expected) return;
        data = fresh;
        $("#jobs").innerHTML = jobs();
        watch();
      } catch (e) {
        notice(e.message);
      }
    }, 1000);
}
function show(i = 0, job) {
  stream?.close();
  stream = null;
  version++;
  clearTimeout(poll);
  tab = i;
  header();
  if (i >= 3) {
    view.innerHTML = [memoryPage, tripPage, runPage][i - 3]();
    if (i === 5) listen();
    return;
  }
  view.innerHTML =
    i === 0
      ? reports()
      : i === 1
        ? video(job)
        : `<h1>任务记录</h1><p>最近 30 个任务　/　切换页面或关闭浏览器后，服务端仍会继续合成。</p><div id="player"></div><article id="jobs">${jobs()}</article>`;
  if (i === 1) {
    gallery();
    $("#query").oninput = gallery;
    $("#theme").onchange = gallery;
  }
  if (i === 2) watch();
  if (i === 0) $("#messages").scrollTop = $("#messages").scrollHeight;
}
async function refresh(i) {
  data = await api("workspace?channel=" + channelId);
  show(i);
}
document.addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target,
    b = e.submitter || f.querySelector("button"),
    d = Object.fromEntries(new FormData(f)),
    origin = version;
  notice("");
  b.disabled = true;
  try {
    if (await featureSubmit(f, d)) return;
    if (f.id === "auth") {
      await api("auth/" + f.dataset.mode, d);
      await refresh(0);
      return;
    }
    if (f.id === "report")
      await api("reports", {
        week: d.week,
        reach: +d.reach,
        orders: d.orders === "" ? null : +d.orders,
      });
    if (f.id === "question") {
      b.textContent = "生成中…";
      await api("assistant", {
        question: d.question,
        ai: d.model === "DeepSeek",
        channel: channelId,
      });
    }
    if (f.id === "story")
      await api("jobs", {
        title: d.title,
        shots: images.map((image, i) => ({ image, text: d["line" + i] })),
      });
    if (version === origin) {
      await refresh(f.id === "story" ? 2 : 0);
      notice(f.id === "story" ? "任务已加入队列" : "已保存", true);
    }
  } catch (err) {
    notice(err.message);
  } finally {
    b.disabled = false;
    if (f.id === "question") b.textContent = "生成周报";
  }
});
document.addEventListener("click", async (e) => {
  const el = e.target.closest("[data-do]");
  if (!el) return;
  const [op, arg] = el.dataset.do.split(" "),
    i = Number(arg);
  notice("");
  try {
    await featureClick(op, i, el);
    if (op === "register" || op === "login")
      return await login(op === "register");
    if (op === "logout") {
      await api("logout", {});
      data = null;
      return await login();
    }
    if (op === "tab") return await refresh(i);
    if (op === "style") {
      await api("preference/" + arg, {});
      return await refresh(0);
    }
    if (op === "edit") {
      const row = data.reports[i];
      for (const k of ["week", "reach", "orders"])
        $("#report").elements[k].value = row[k] ?? "";
      $("#report").elements.orders.focus();
    }
    if (op === "csv") {
      const rows = data.reports.map((r) =>
        [r.week, r.reach, r.orders ?? "", r.rate].join(","),
      );
      const a = document.createElement("a");
      a.href = URL.createObjectURL(
        new Blob(["\ufeff周次,触达,成交,转化率\r\n" + rows.join("\r\n")], {
          type: "text/csv",
        }),
      );
      a.download = "周报.csv";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }
    if (op === "pick") {
      const j = +$("#target").value;
      images[j] = i;
      $("#shot" + j).src = img(i);
      notice(
        "镜头 " +
          (j + 1) +
          " 已换为" +
          data.catalog.find((r) => r.id === i)?.name,
        true,
      );
    }
    if (op === "copy") return show(1, data.jobs[i]);
    if (op === "play")
      $("#player").innerHTML =
        `<video autoplay controls src="/api/jobs/${data.jobs[i].id}/movie.mp4"></video>`;
    if (op === "cancel" || op === "resume") {
      await api("jobs/" + data.jobs[i].id + "/" + op, {});
      await refresh(2);
    }
  } catch (err) {
    notice(err.message);
  }
});
if (location.hash) location.replace("/index.html" + location.hash);
else
  refresh(0)
    .catch(() => login())
    .catch((e) => notice(e.message));
