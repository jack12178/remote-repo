"""Browser acceptance for both workspaces. Use disposable data."""

import os, secrets
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

base = os.getenv("ZF_URL", "http://127.0.0.1:18762")
with sync_playwright() as pw:
    b = pw.chromium.launch(
        executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"),
        args=["--no-sandbox"],
    )
    p = b.new_page(viewport={"width": 1400, "height": 900})
    p.set_default_timeout(10000)
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))

    def click(t):
        p.get_by_role("button", name=t, exact=True).first.click()

    def register():
        click("首次使用，创建账号")
        p.wait_for_selector("#auth[data-mode=register]")
        p.fill("#auth [name=name]", "qa_" + secrets.token_hex(4))
        p.fill("#auth [name=password]", secrets.token_urlsafe())
        if p.locator("[name=invite]").count():
            p.fill("[name=invite]", os.getenv("ZF_INVITE", ""))
        click("注册并进入")
        p.wait_for_selector("#report")

    def shot(n):
        if os.getenv("ZF_SCREENSHOTS"):
            p.screenshot(path="guides/server-" + n + ".png", full_page=True)

    p.goto(base)
    register()
    click("知识记忆")
    p.fill("#note [name=topic]", "订单延迟")
    p.fill("#note textarea", "检查付款批次是否同步")
    click("保存记录")
    p.wait_for_selector(".entry")
    p.fill("#diagnose input", "本周订单延迟")
    click("检索记录并检查任务")
    expect(p.locator("#plans")).to_contain_text("检查付款批次是否同步")
    expect(p.locator("#events")).to_contain_text("汇总完成")
    click("运营周报")
    p.locator("summary").click()
    click("填入示例")
    click("提交核对")
    expect(p.locator("#plans")).to_contain_text("33.3%")
    click("退回")
    click("从检查点继续")
    expect(p.locator("#events")).to_contain_text("从上次已提交步骤继续")
    shot("audit")
    click("审核并入库")
    expect(p.locator("#events")).to_contain_text("已审核并写入周报")
    click("运营周报")
    expect(p.locator("tbody")).to_contain_text("33.3%")
    p.fill("#channelForm input", "业务复盘")
    click("新建会话")
    expect(p.locator("#channel option:checked")).to_have_text("业务复盘")
    p.fill("#question input", "订单延迟")
    click("生成周报")
    expect(p.locator("#messages")).to_contain_text("检查付款批次")
    p.select_option("#channel", "0")
    expect(p.locator("#messages")).to_be_empty()
    click("旅游攻略")
    click("校验并保存")
    p.wait_for_selector(".warn")
    shot("route")
    click("采用调整时间")
    assert p.locator("[type=time]").last.input_value() > "09:45"
    with p.expect_download() as download:
        click("下载攻略")
    assert "雷峰塔" in download.value.path().read_text()
    from zipfile import ZipFile

    with p.expect_download() as cards:
        p.get_by_text("下载逐站图卡 ZIP").first.click()
    with ZipFile(cards.value.path()) as z:
        assert len(z.namelist()) == 2 and "雷峰塔" in z.read("stop-02.svg").decode()
    click("酒店短片")
    p.locator("summary").first.click()
    p.set_input_files(
        "#upload [type=file]", str(next(Path("public/photos").glob("*.jpg")))
    )
    p.fill("#upload [name=name]", "私有湖畔")
    p.fill("#upload [name=tags]", "露台 湖景")
    click("上传到我的素材库")
    p.locator("#gallery [data-do^=pick]", has_text="私有湖畔").click()
    photo = p.locator("#shot0").get_attribute("src")
    assert int(photo.split("/")[-1]) > 5
    click("本地分镜草稿")
    expect(p.locator("[name=line0]")).to_have_value("走进湖畔假日酒店，从私有湖畔开始")
    p.locator("#gallery summary").first.click()
    p.fill("#gallery [name=tags]", "露台 下午茶")
    click("更新")
    expect(p.locator("#notice")).to_contain_text("标签已更新")
    p.fill("#query", "下午茶")
    expect(p.locator("#gallery")).to_contain_text("私有湖畔")
    click("制作 SVG 封面")
    links = p.locator("[download='cover.svg']")
    expect(links).to_have_count(3)
    cover = links.first.get_attribute("href")
    with p.expect_download() as dl:
        links.first.click()
    assert "data:image/jpeg;base64" in dl.value.path().read_text()
    p.set_viewport_size({"width": 375, "height": 850})
    for tab in ["执行记录", "旅游攻略", "知识记忆", "运营周报", "酒店短片"]:
        click(tab)
        p.wait_for_timeout(300)
        if tab in ["运营周报", "酒店短片"]:
            p.locator("summary").first.click()
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"), tab
    click("退出")
    register()
    for path in (photo, cover):
        assert p.request.get(base + path).status == 404
    assert p.request.get(base + "/api/plans").json() == []
    assert not errors, errors
    b.close()
    print(
        "OK: memory, evidence, SSE, review, channels, routes, upload, outline, covers, mobile, isolation"
    )
