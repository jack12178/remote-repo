// Personal implementation. A report only joins records from the same period.
const Dewu = (() => {
  function weekly(reach, orders, period, orderPeriod) {
    const count = value => Number.isSafeInteger(value) && value >= 0;
    if (!count(reach)) throw new RangeError("触达数无效");
    if (orders == null) return {status: "waiting", rate: null};
    if (orderPeriod !== period) return {status: "stale", rate: null};
    if (!count(orders) || orders > reach) throw new RangeError("成交人数无效");
    if (!reach) return {status: "empty", rate: null};
    return {status: "ready", rate: (100 * orders / reach).toFixed(1) + "%"};
  }

  // The vocabulary is intentionally small. Ambiguous statements require clarification.
  function preference(current, input) {
    const text = input.normalize("NFKC").replace(/[\p{P}\s]/gu, "");
    const options = ["列表","表格"].filter(word => text.includes(word));
    if (options.length !== 1 || /不|别|取消|非|禁止|拒绝/.test(text))
      return {value: current, action: "clarify", note: "请明确选择一种周报格式，原偏好未变"};
    const value = options[0];
    if (text === "周报使用" + current)
      return {value, action: "duplicate", note: "与当前记忆一致，跳过写入"};
    if (current === value)
      return {value, action: "merge", note: "同一格式的不同表达，已合并"};
    return {value, action: "replace", note: "已将周报格式从" + current + "改为" + value};
  }

  // A run ID prevents late worker events from updating a resumed plan.
  function start(id = 1) {
    return {id, phase: "running", completed: ["知识库"], events: ["创建计划","知识库检索完成","开始日志检索"]};
  }
  function advance(plan, action, id = plan.id) {
    if (id !== plan.id) return plan;
    const append = (...events) => plan.events.concat(events);
    if (plan.phase === "running" && action === "stop")
      return {...plan, phase: "paused", events: append("取消日志检索","保留知识库检查点")};
    if (plan.phase === "paused" && action === "resume")
      return {...plan, id: plan.id+1, phase: "running", events: append("复用知识库检查点","重新检索日志")};
    if (plan.phase === "running" && action === "finish")
      return {...plan, phase: "done", completed: [...plan.completed,"日志","汇总"], events: append("日志检索完成","汇总回复")};
    if (plan.phase === "done" && action === "restart") return start(plan.id+1);
    return plan;
  }
  return {weekly, preference, start, advance};
})();
if (typeof module !== "undefined") module.exports = Dewu;
