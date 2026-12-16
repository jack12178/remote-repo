const test = require('node:test');
const assert = require('node:assert/strict');
const dw = require('../public/dewu');
const ct = require('../public/ctrip');

test('周报区分缺失、零成交、跨周、无触达并拒绝不合法计数', () => {
  assert.equal(dw.weekly(100,null,1,1).status,'waiting');
  assert.equal(dw.weekly(100,0,1,1).rate,'0.0%');
  assert.equal(dw.weekly(100,15,2,1).status,'stale');
  assert.equal(dw.weekly(0,0,1,1).status,'empty');
  assert.equal(dw.weekly(3,1,1,1).rate,'33.3%');
  assert.throws(()=>dw.weekly(8,9,1,1), RangeError);
});
test('偏好判重、同义表达、变更和歧义', () => {
  assert.equal(dw.preference('表格','周报 使用表格。').action,'duplicate');
  assert.equal(dw.preference('表格','请用表格展示').action,'merge');
  assert.equal(dw.preference('表格','周报用列表').value,'列表');
  for(const q of ['表格或列表','不用列表','不确定']) assert.equal(dw.preference('表格',q).action,'clarify');
});
test('取消后到达的旧执行事件不得覆盖新检查点', () => {
  const plan = dw.start();
  const stopped = dw.advance(plan,'stop');
  assert.equal(dw.advance(stopped,'finish'),stopped);
  const resumed = dw.advance(stopped,'resume');
  assert.equal(dw.advance(resumed,'finish',plan.id),resumed);
  const done = dw.advance(resumed,'finish');
  assert.deepEqual(done.completed,['知识库','日志','汇总']);
  assert.equal(dw.advance(done,'finish'),done);
});
test('素材检索同时满足主题与关键词',()=>{
  assert.equal(ct.rank(0)[0].i,0);
  assert.equal(ct.rank(1)[0].i,1);
  assert.deepEqual(ct.rank(2,'泳池 夜景').map(x=>x.i),[2]);
  assert.equal(ct.rank(0,'火车').length,0);
});
test('仅重试失败和内容发生改变的分镜，重复执行不再生成',()=>{
  const s={script:['A','B','C'],photo:0,timeout:true};
  ct.restore(s);
  s.photo=3;
  ct.edit(s);
  assert.deepEqual(ct.retry(s),[0,2]);
  assert.deepEqual(s.reused,[1]);
  assert.deepEqual(ct.retry(s),[]);
  s.script[1]='新';
  ct.edit(s);
  assert.deepEqual(ct.pending(s),[1]);
  s.script[1]='B';
  ct.edit(s);
  assert.deepEqual(ct.pending(s),[]);
  assert.equal(s.video,1);
});
test('分镜字幕每段 5 秒',()=>{
  assert.match(ct.subtitles(['A','B','C']),/3\r\n00:00:10,000 --> 00:00:15,000\r\nC/);
});
