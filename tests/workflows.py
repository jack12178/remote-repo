from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 p=b.new_page();p.set_default_timeout(2200)
 err=[]
 p.on('pageerror',lambda e:err.append(str(e)))
 p.on('response',lambda r:err.append(r.url) if r.status>=400 else None)
 def go(r):
  p.goto('http://127.0.0.1:18761/'+r);p.wait_for_timeout(65)
  assert not err,err
 def click(a):p.locator('[data-act="'+a+'"]').first.click()
 def see(t):assert t in p.locator('main').inner_text(),t
 def shot(n):
  if __import__('os').getenv('ZF_SCREENSHOTS'):p.screenshot(path='docs/'+n+'.png',full_page=True)
 def send(t,v):
  p.fill('[name='+t+']',v);p.locator('[name='+t+']').press('Enter')
 for w in [1440,390,320,820]:
  p.set_viewport_size(dict(width=w,height=970))
  for path in ['','about','mobile','#dewu','#ctrip','#video','#report','#assets','#trace','#guide','#queue','#memory','#tasks','#inbox','mobile#video','mobile#inbox']:
   go(path)
   if w==1440 and path in ['','#video','#inbox','#assets','#tasks']:shot(path[1:] or 'desktop')
   if w==390 and path=='mobile':shot('mobile')
   assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),(w,path)
  print('layout OK',w,flush=True)
 for w in [1440,390]:
  p.set_viewport_size(dict(width=w,height=970))
  go('');p.evaluate("localStorage.clear()");p.reload()
  p.locator('.hero').first.click();p.locator('.hero').click();see('我的会话')
  click('new');send('q','<i>周报</i>');see('订单未到');assert not p.locator('.mine i').count()
  p.locator('.assistant a').last.click();see('补齐本周订单')
  send('buy','23');see('23.0%')
  with p.expect_download() as dl:click('export')
  assert '23.0%' in open(dl.value.path()).read()
  click('source 2');see('0.0%');click('source 4');see('不适用')
  go('#memory');click('mem 2');go('#report');see('运营周报 · 列表')
  go('#trace');click('trace');p.reload();see('从检查点续跑');click('trace');see('汇总回复')
  go('#guide');click('plan 1');see('两页行程已同步')
  go('#queue')
  for j in ['0','1']:click('queue '+j);click('queue '+j)
  go('#video');click('retry');see('复用 2 镜');click('approve')
  go('#assets');click('theme 1');click('photo 1');go('#video');see('2 / 3 已完成')
  send('line1','推开窗');click('retry');see('复用 1 镜');click('reject');click('retry');click('approve')
  with p.expect_download() as dl:click('story')
  assert '推开窗' in open(dl.value.path()).read()
  go('#tasks');click('filter 1');see('没有任务');click('filter 2');assert p.locator('.task').count()==7
  assert not err,err
  print('workflow OK',w,flush=True)
