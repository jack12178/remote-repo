let channelId = 0,
  stream = null,
  results = [],
  searchKey = 0;
const img = (id) => "/api/materials/" + id;
function bar() {
  return `<div class="row"><select aria-label="选择对话" id="channel"><option value="0">默认会话</option>${data.channels.map((c) => `<option value="${c.id}" ${c.id === channelId ? "selected" : ""}>${esc(c.title)}</option>`).join("")}</select>
 <form id="channelForm" class="row"><input required name="text" maxlength="60" placeholder="新会话名称"><button>新建会话</button></form></div>`;
}
function importForm() {
  return `<article class="block"><details><summary>从 CRM 和 ERP 导入 CSV，生成待审核周报</summary>
 <p>每个文件最多 5,000 行。客户编号按文本去重，仅统计本周触达名单内的付款人。只提交表头代表已确认无成交，留空代表订单未到。请使用脱敏编号。</p>
 <form id="join"><label>统计周<input type="week" name="week" value="${currentWeek()}" required></label><div class="row">
 ${["crm", "erp"].map((k, i) => `<label>${k.toUpperCase()} · ${i ? "成交数据，paid 填 0 或 1" : "触达数据"}<input type="file" accept=".csv" data-load="${k}"><textarea rows="5" name="${k}" ${i ? "" : "required"} placeholder="week,customer${i ? ",paid" : ""}"></textarea></label>`).join("")}</div>
 ${button("填入示例", "sample")}<button>提交核对</button></form></details></article>`;
}
function memoryPage() {
  return `<h1>知识与记忆</h1><p>得物 · 新偏好会替代相同主题的旧偏好，归档后不再召回。相同来源、主题和内容只保存一次。</p>
 <div class="grid"><div><article><h2>写入记录</h2><form id="note">
 <label>来源<select name="kind"><option>知识</option><option>偏好</option><option>日志</option></select></label>
 <label>主题<input required name="topic" maxlength="48" placeholder="订单延迟"></label>
 <label>内容<textarea required rows="5" name="content" maxlength="1600" placeholder="记录排查步骤、周报要求或脱敏日志"></textarea></label><button>保存记录</button></form></article>
 <article><h2>排障助手</h2><form id="diagnose"><label>排查问题<input name="text" required maxlength="120" placeholder="本周订单延迟如何处理？"></label><button>检索记录并检查任务</button></form></article></div>
 <article><h2>最近记录 · ${data.notes.length}</h2><input type="search" id="notesFilter" placeholder="搜索主题或内容">
 ${data.notes.map((n) => `<div class="job entry"><span class="badge">${n.kind} #${n.id}</span>　<strong>${esc(n.topic)}</strong><div class="answer">${esc(n.content)}</div>${n.active ? button("归档", "archive " + n.id) : "<small>已归档</small>"}</div>`).join("") || '<p class="hint">写入第一条记录后，在周报助手中输入相关问题即可看到引用。</p>'}</article></div>`;
}
function stopRow(name, time = "12:00", stay = 45) {
  return `<div class="route-row"><label>地点<select>${data.pois.map((v) => `<option ${v === name ? "selected" : ""}>${v}</option>`).join("")}</select></label><label>到达<input type="time" value="${time}" required></label><label>停留分钟<input type="number" value="${stay}" min="0" max="480" required></label>${button("移除", "removeStop")}</div>`;
}
function tripPage() {
  return `<h1>旅游攻略</h1><p>携程 · 杭州一日游　/　按站点顺序检查时间冲突，上一站延误会顺延后续行程。</p>
 <article><form id="itinerary"><label>行程名称<input name="name" required maxlength="60" value="西湖半日游"></label>
 <div id="stops">${stopRow(data.pois[0], "09:00") + stopRow(data.pois[1], "09:30")}</div>
 ${button("增加一站", "addStop")}
 <label>路线来源<select name="source"><option>离线估算</option>${data.liveMap ? "<option>高德驾车路线</option>" : ""}</select></label>
 <small>离线使用直线距离 × 1.4，按 24 km/h 另加 5 分钟，不代表真实路线或开放时间。${data.liveMap ? "高德会收到站点坐标。" : ""}</small><button>校验并保存</button></form></article>
 ${data.routes.map((r, i) => `<article><div class="row"><h2>${esc(r.name)}</h2><span class="badge">${r.live ? "高德驾车" : "离线估算"}</span>${button("采用调整时间", "applyRoute " + i)}${button("下载攻略", "routeFile " + i)}<a download href="/api/routes/${r.id}/cards">下载逐站图卡 ZIP</a></div>${r.pages.map((p, k) => `<div class="job"><strong>${String(k + 1).padStart(2, "0")}　${p.name}　${p.adjusted}</strong>　停留 ${p.stay} 分钟　${k ? p.km + " km · " + p.minutes + " 分钟" : ""} ${p.delay ? `<b class="warn">原定 ${p.time}，顺延 ${p.delay} 分钟</b>` : ""}</div>`).join("")}</article>`).join("")}`;
}
function mediaForm() {
  return `<article><details><summary>上传素材和生成封面</summary>
 <form id="upload"><label>图片文件 · JPG、PNG 或 WebP，最大 680 KiB<input type="file" name="file" accept="image/jpeg,image/png,image/webp" required></label>
 <div class="row"><label>素材名称<input name="name" required maxlength="50"></label><label>标签<input name="tags" required maxlength="80" placeholder="湖景 亲子"></label></div><button>上传到我的素材库</button></form>
 <form id="covers"><label>封面标题<input required maxlength="32" name="title" value="湖畔假日酒店"></label>
 <label>选择图片<select name="choice"><option value="batch">用当前三个镜头批量制作</option><option value="single">仅用首镜，优先处理</option></select></label><button>制作 SVG 封面</button></form>
 <small>相同标题与图片复用同一任务，可在执行记录下载。图片由模板排版。</small></details></article>`;
}
async function assetSearch() {
  const key = ++searchKey;
  $("#gallery").textContent = "检索中…";
  const theme = $("#theme").value,
    query = $("#query").value;
  try {
    const rows = await api(
      "materials?" + new URLSearchParams({ theme, query }),
    );
    if (key !== searchKey || !$("#gallery")) return;
    $("#gallery").innerHTML =
      rows
        .map(
          (
            r,
          ) => `<div>${button(`<img src="${img(r.id)}" alt="">${esc(r.name)} · ${r.score} 分`, "pick " + r.id)}
 ${r.id >= 6 ? `<details><summary>修改标签</summary><form id="tags-${r.id}"><input name="name" required maxlength="50" value="${esc(r.name)}"><input name="tags" required maxlength="80" value="${esc(r.tags)}"><button>更新</button></form></details>` : ""}</div>`,
        )
        .join("") || "没有匹配的素材";
  } catch (e) {
    notice(e.message);
  }
}
const states = {
  queued: "排队中",
  running: "执行中",
  review: "待审核",
  done: "已完成",
  failed: "失败",
  cancelled: "已中止",
};
function runPage() {
  return `<h1>执行记录</h1><p>周报核对、知识检索与封面任务　/　视频合成及下载请前往「任务记录」。</p>
 <div class="grid runs"><article><h2>最近任务</h2><div id="plans"></div></article><article><h2>实时事件 <small id="linkState">连接中</small></h2><div id="events"></div></article></div>`;
}
async function loadPlans() {
  const current = version;
  try {
    const list = await api("plans");
    if (current !== version || !$("#plans")) return;
    results = list;
    $("#plans").innerHTML =
      list
        .map(
          (
            r,
            i,
          ) => `<div class="job"><div class="row"><strong>${esc(r.label)}</strong><span class="badge">${states[r.state]}</span></div>
 <small>${r.id.slice(0, 6)} · 步骤 ${r.step}/${r.kind === "cover" ? 1 : 3}　${new Date(r.created * 1000).toLocaleString()}</small>
 ${r.result.text ? `<div class="answer">${esc(r.result.text)}</div>` : ""}
 ${
   r.state === "review"
     ? `<small>确认后会更新同一周已有数据。</small><div class="row">${button("审核并入库", "approve " + i, "")}${button("退回", "cancelPlan " + i)}</div>`
     : ["queued", "running"].includes(r.state)
       ? button("中止", "cancelPlan " + i)
       : ["failed", "cancelled"].includes(r.state)
         ? button("从检查点继续", "resumePlan " + i)
         : r.kind === "cover"
           ? `<a class="row" href="/api/covers/${r.id}" download="cover.svg"><img class="thumb" src="/api/covers/${r.id}" alt="">下载封面</a>`
           : ""
 }</div>`,
        )
        .join("") || "<p>还没有任务。请先导入周报、启动排障或制作封面。</p>";
  } catch (e) {
    notice(e.message);
  }
}
function listen() {
  loadPlans();
  stream = new EventSource("/api/events");
  stream.onopen = () => {
    if ($("#linkState")) $("#linkState").textContent = "已连接";
  };
  stream.onerror = () => {
    if ($("#linkState")) $("#linkState").textContent = "重连中";
  };
  let debounce;
  stream.onmessage = (e) => {
    const r = JSON.parse(e.data),
      log = $("#events");
    if (!log || document.getElementById("evt" + r.seq)) return;
    log.insertAdjacentHTML(
      "afterbegin",
      `<div class="job" id="evt${r.seq}"><small>#${r.seq}　${r.task.slice(0, 6)}　${r.channel}</small><div>${esc(r.message)}</div></div>`,
    );
    if (log.children.length > 60) log.lastChild.remove();
    clearTimeout(debounce);
    debounce = setTimeout(() => {
      if (tab === 5 && data) loadPlans();
    }, 80);
  };
}
async function featureSubmit(f, d) {
  let msg = "已保存",
    dest = tab;
  switch (f.id) {
    case "channelForm":
      channelId = (await api("channels", d)).id;
      break;
    case "join":
      await api("import", d);
      dest = 5;
      break;
    case "note":
      msg = (await api("notes", d)).message;
      break;
    case "diagnose":
      await api("diagnose", d);
      dest = 5;
      break;
    case "itinerary": {
      const stops = [...f.querySelectorAll(".route-row")].map((row) => ({
        name: row.querySelector("select").value,
        time: row.querySelector("[type=time]").value,
        stay: +row.querySelector("[type=number]").value,
      }));
      if (stops.length < 2) throw Error("请至少添加两站");
      await api("routes", {
        name: d.name,
        stops,
        live: d.source === "高德驾车路线",
      });
      break;
    }
    case "upload": {
      if (d.file.size > 680 * 1024)
        throw Error("请先把图片缩小到 680 KiB 以内");
      const content = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result.split(",")[1]);
        reader.onerror = () => reject(Error("读取失败"));
        reader.readAsDataURL(d.file);
      });
      await api("materials", { name: d.name, tags: d.tags, content });
      data = await api("workspace?channel=" + channelId);
      f.reset();
      $("#query").value = d.name;
      await assetSearch();
      notice("已上传，点击下方图片应用到镜头", true);
      return true;
    }
    case "covers":
      await api("covers", {
        title: d.title,
        images: d.choice === "batch" ? images : images.slice(0, 1),
      });
      dest = 5;
      break;
    default:
      if (!f.id.startsWith("tags-")) return false;
      await api("materials/" + f.id.slice(5), d);
      data = await api("workspace?channel=" + channelId);
      $("#query").value = "";
      await assetSearch();
      notice("标签已更新", true);
      return true;
  }
  await refresh(dest);
  notice(msg, true);
  return true;
}
async function featureClick(op, i, el) {
  if (op === "draft") {
    const f = $("#story"),
      title = f.elements.title.value;
    if (!title.trim()) throw Error("请填写标题");
    const before = JSON.stringify([images, ...new FormData(f)]);
    el.disabled = true;
    try {
      const { lines } = await api("outline", { title, images, ai: !!i });
      if (!f.isConnected) return;
      if (before !== JSON.stringify([images, ...new FormData(f)]))
        throw Error("分镜已有修改，已保留当前内容");
      lines.forEach((v, k) => (f.elements["line" + k].value = v));
      notice("草稿已填入，检查字幕后提交合成", true);
    } finally {
      el.disabled = false;
    }
  }
  if (op === "sample") {
    const w = $("#join").elements.week.value;
    $("#join").elements.crm.value =
      "week,customer\n" + [1, 1, 2, 3].map((x) => w + ",C" + x).join("\n");
    $("#join").elements.erp.value =
      "week,customer,paid\n" +
      [1, 1, 4].map((x) => w + ",C" + x + ",1").join("\n");
  }
  if (op === "archive") {
    await api("notes/" + i + "/archive", {});
    await refresh(3);
  }
  if (op === "removeStop") el.closest(".route-row").remove();
  if (op === "addStop" && $("#stops").children.length < 10)
    $("#stops").insertAdjacentHTML(
      "beforeend",
      stopRow(data.pois[$("#stops").children.length % data.pois.length]),
    );
  if (op === "applyRoute") {
    const r = data.routes[i];
    $("#itinerary").elements.name.value = r.name;
    $("#stops").innerHTML = r.pages
      .map((s) => stopRow(s.name, s.adjusted, s.stay))
      .join("");
    $("#itinerary").scrollIntoView();
  }
  if (op === "routeFile") {
    const r = data.routes[i],
      a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob(
        [
          [
            r.name,
            r.live ? "高德驾车" : "离线估算",
            ...r.pages.map(
              (s) => s.adjusted + " " + s.name + " 停留 " + s.stay + " 分钟",
            ),
          ].join("\n"),
        ],
        { type: "text/plain;charset=utf-8" },
      ),
    );
    a.download = "行程.txt";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  if (["approve", "cancelPlan", "resumePlan"].includes(op)) {
    await api("plans/" + results[i].id + "/" + op.replace("Plan", ""), {});
    await loadPlans();
  }
}
document.addEventListener("change", async (e) => {
  try {
    if (e.target.id === "channel") {
      channelId = +e.target.value;
      await refresh(0);
    }
    if (e.target.dataset.load && e.target.files.length) {
      const file = e.target.files[0];
      if (file.size > 200000) throw Error("CSV 文件过大");
      $("#join").elements[e.target.dataset.load].value = await file.text();
    }
  } catch (err) {
    notice(err.message);
  }
});
document.addEventListener("input", (e) => {
  if (e.target.id === "notesFilter")
    document
      .querySelectorAll(".entry")
      .forEach(
        (row) => (row.hidden = !row.textContent.includes(e.target.value)),
      );
});
