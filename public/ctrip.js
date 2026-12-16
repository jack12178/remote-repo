// Each image ID points to a fixed local asset. Changing the asset or the
// narration invalidates only the matching shot in the current snapshot.
const Ctrip = (() => {
  const catalog = [
    ["湖畔 山景 晨光 湖景",96,[98,30,65]],
    ["餐厅 早餐 双人 美食",94,[30,99,74]],
    ["泳池 夜景 度假",91,[65,53,67]],
    ["泳池 亲子 家庭",92,[49,45,97]],
    ["湖景 水上 别墅",89,[91,69,76]],
    ["客房 暖阳 亲子",90,[60,72,88]],
  ];
  function rank(theme, query = "") {
    const terms = query.trim().split(/\s+/);
    return catalog.map(([tags, quality, scores],i) =>
      ({i, tags, n: Math.round(0.7*scores[theme] + 0.3*quality)}))
      .filter(row => terms.every(term => row.tags.includes(term)))
      .sort((a,b) => b.n-a.n || a.i-b.i);
  }
  function signatures(state) {
    return state.script.map((text,i) => JSON.stringify([[state.photo,5,1][i],text,5]));
  }
  function restore(state) {
    if (!state.snapshot) {
      state.snapshot = signatures(state);
      for (const i of state.dirty || []) state.snapshot[i] = null;
    }
    if (state.timeout !== false) state.snapshot[2] = null;
  }
  function pending(state) {
    restore(state);
    return signatures(state).flatMap((sig,i) => state.snapshot[i] === sig ? [] : [i]);
  }
  function edit(state) {
    state.dirty = pending(state).filter(i => i !== 2 || !state.timeout);
    state.video = pending(state).length ? 0 : 1;
  }
  function retry(state) {
    const missing = pending(state);
    if (!missing.length) return [];
    const updated = signatures(state);
    state.reused = updated.map((_,i) => i).filter(i => !missing.includes(i));
    for (const i of missing) state.snapshot[i] = updated[i];
    state.timeout = false;
    state.dirty = [];
    state.video = 1;
    return missing;
  }
  function subtitles(lines) {
    const stamp = n => new Date(n * 5000).toISOString().slice(11,23).replace(".",",");
    return lines.map((line,i) =>
      [i+1,stamp(i)+" --> "+stamp(i+1),line.trim()].join("\r\n")).join("\r\n\r\n")+"\r\n";
  }
  return {rank, restore, edit, pending, retry, subtitles};
})();
if (typeof module !== "undefined") module.exports = Ctrip;
