"""로컬 학습실의 풀이 → 노트 → 해설 → 다음 문항 흐름을 Playwright로 검증한다."""
import sys
from playwright.sync_api import expect, sync_playwright


def check_flow(page, url, touch):
    page.goto(url.rstrip("/") + "/#ml-5")
    topic = page.locator("article:target")
    question = topic.locator('[data-cram-link="L4Q1"]')

    def select(control):
        if touch:
            control.tap()
        else:
            control.click()

    select(question)
    location = page.url
    reader = page.locator("dialog.ws-reader")
    book = reader.frame_locator(".ws-primary")
    select(book.locator("label:has(input[type=radio]):visible").first)
    select(reader.get_by_role("button", name="관련 개념", exact=True))
    select(reader.locator(".ws-back"))
    expect(book.locator("input[type=radio]:checked")).to_have_count(1)
    select(book.locator("#grade"))
    expect(book.locator(".feedback .verdict")).to_be_visible()
    expect(book.locator(".cram-concept")).to_be_visible()
    select(book.locator(".back-to-example a"))
    notes = reader.frame_locator(".ws-reference iframe")
    select(notes.locator(".gl-launch"))
    drawer = notes.locator("dialog[open]")
    select(drawer.get_by_role("button", name="닫기", exact=True))
    expect(drawer).to_have_count(0)
    select(reader.get_by_role("button", name="해설로 돌아가기"))
    expect(book.locator(".feedback .verdict")).to_be_visible()
    select(reader.get_by_role("button", name="다음 문제", exact=True))
    current = topic.locator('.ws-q[aria-current="true"]').get_attribute("data-cram-link")
    assert current != "L4Q1"
    expect(book.locator(f'[data-cram-id="{current}"]')).to_be_attached()
    expect(book.locator("#grade")).to_be_visible()
    assert page.url == location
    select(reader.get_by_role("button", name="학습 닫기"))
    expect(reader).to_have_count(0)


if __name__ == "__main__":
    origin = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:3186"
    with sync_playwright() as playwright:
        for width, height, touch in [(320, 640, True), (1280, 800, False)]:
            browser = playwright.webkit.launch()
            page = browser.new_page(viewport={"width": width, "height": height},
                                    is_mobile=touch, has_touch=touch)
            check_flow(page, origin, touch)
            browser.close()
            print(f"{width}×{height} 풀이 흐름 통과")
