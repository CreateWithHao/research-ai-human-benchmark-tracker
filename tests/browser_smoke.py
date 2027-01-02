"""Optional end-to-end checks with Playwright Chromium. No HTTP server or external requests."""
import csv
import json
from decimal import Decimal
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
BUNDLE = ROOT / "dist" / "ai-human-benchmarks.html"
SITE = "https://benchmarks.test/dashboard/"
ROWS = json.loads((ROOT / "results.json").read_text())
PROJECTS = json.loads((ROOT / "data/catalog.json").read_text())
CASES = json.loads((ROOT / "data/comparisons.json").read_text())


def serve_asset(route):
    url = route.request.url
    if url.startswith("file:"):
        return route.continue_()
    if url.startswith(SITE):
        name = urlsplit(url).path.removeprefix("/dashboard/") or "index.html"
        path = (ROOT / name).resolve()
        if ROOT in path.parents and path.is_file():
            return route.fulfill(path=path)
    route.abort()


def open_page(context, url, errors):
    page = context.new_page()
    page.set_default_timeout(5000)
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
    # Capture the actual share-button payload without modifying the system clipboard.
    page.add_init_script("""Object.defineProperty(navigator, 'clipboard',
        {value: {writeText: async value => { window.copiedURL = value; }}});""")
    page.goto(url)
    page.wait_for_selector("#catalog-list .project", state="attached")
    assert page.locator("#project-count").inner_text() == str(len(PROJECTS))
    assert page.locator("h1").inner_text() == page.title().split(" | ")[0]
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    return page


def copy_and_open(page, button, errors):
    page.evaluate("window.copiedURL = ''")
    page.locator(button).first.click()
    page.wait_for_function("window.copiedURL")
    return open_page(page.context, page.evaluate("window.copiedURL"), errors)


def download(page, kind):
    with page.expect_download() as event:
        page.locator("#download-" + kind).click()
    with TemporaryDirectory() as folder:
        path = Path(folder) / event.value.suggested_filename
        event.value.save_as(path)
        with path.open(encoding="utf-8-sig", newline="") as reader:
            return json.load(reader) if kind == "json" else list(csv.DictReader(reader))


def check_study(page):
    tested = {row["project"] for row in ROWS if row["status"] != "reference_only"}
    passed = {row["project"] for row in ROWS if row["status"] in ("above_human_mean", "gold_standard")}
    counts = [int(n) for n in page.locator("#plot-study strong").all_text_contents()]
    assert counts == [len(PROJECTS), len(tested), len(passed), len(tested - passed)]
    details = page.locator("#plot-study small").all_text_contents()
    assert f"{len(ROWS):,}" in details[0] and str(len(PROJECTS) - len(tested)) in details[1]
    assert page.evaluate("""() => {
        const {projects, highlighted} = chart.summary;
        const scope = byId("plot-scope").textContent;
        return byId("plot-title").textContent === document.querySelector("h1").innerText
            && scope.includes(t(mode + "Mode")) && scope.includes(t("plotShown", projects))
            && (!chart.data.showAll || !highlighted || scope.includes(t("plotHighlighted", highlighted)));
    }""")


def check_plot_download(page):
    # Both the image and the on-screen scope follow the current plot. Exporting
    # from a phone must not change the live coordinates or the selected point.
    check_study(page)
    state = "() => [chart.selectedPoint, chart.points.map(p => [p.row.id, p.x, p.y])]"
    before = page.evaluate(state)
    page.evaluate("""() => {
        const ctx = CanvasRenderingContext2D.prototype;
        const original = ctx.fillText;
        window.exportedText = [];
        ctx.fillText = function(value, ...args) {
            if (!this.canvas.isConnected) window.exportedText.push(String(value));
            return original.call(this, value, ...args);
        };
        window.restorePaint = () => { ctx.fillText = original; };
    }""")
    try:
        with page.expect_download() as event:
            page.locator("#save-plot").click()
        with TemporaryDirectory() as folder:
            path = Path(folder) / event.value.suggested_filename
            event.value.save_as(path)
            png = path.read_bytes()
            assert path.suffix == ".png" and png.startswith(b"\x89PNG\r\n\x1a\n")
            assert int.from_bytes(png[16:20], "big") == 2400
            assert int.from_bytes(png[20:24], "big") >= 1400
    finally:
        page.evaluate("restorePaint()")
    assert before == page.evaluate(state)
    labels = page.locator("#plot-title, #plot-scope, #plot-study strong, #plot-study small").all_text_contents()
    exported = page.evaluate("exportedText")
    assert all(text in exported for text in labels)
    assert page.locator("#plot-unit").text_content() in exported or page.evaluate("mode === 'open' && exportedText.includes(t('openCaption'))")


def check_chart(page, errors, mobile):
    assert page.locator("#overview-mode").get_attribute("aria-pressed") == "true"
    assert page.locator("#background-key").is_visible()
    assert page.locator("#below-key").is_visible()
    assert page.evaluate("chart.points.some(p => p.row.reference_kind === 'gold_cutoff')")
    assert page.evaluate("chart.points.some(p => p.row.reference_kind === 'human_mean')")
    assert page.evaluate("chart.summary.projects") == (5 if mobile else 12)
    check_study(page)
    earliest = page.evaluate("""() => {
        const p = chart.points.reduce((a, b) => a.time < b.time ? a : b);
        return [p.row.project, p.row.id, p.row.date, p.row.status, p.x >= 0];
    }""")
    assert earliest == ["imagenet", "audit-imagenet-01", "2010", "reference_only", True]
    # Check the actual first tick as well as the date stored in the observation.
    ticks = page.evaluate("""() => {
        const ctx = document.querySelector('#plot').getContext('2d');
        const ticks = [];
        const paint = ctx.fillText;
        ctx.fillText = function(label, ...args) {
            if (/^20[0-9]{2}$/.test(label)) ticks.push(label);
            paint.call(this, label, ...args);
        };
        try { chart.draw(); } finally { ctx.fillText = paint; }
        return ticks;
    }""")
    assert ticks[0] == "2010" and any("2010" < year < "2020" for year in ticks), ticks
    page.select_option("#point-select", earliest[1])
    assert "2010" in page.locator("#chart-detail").inner_text()
    assert "71.8" in page.locator("#chart-detail").inner_text()
    shared = copy_and_open(page, "#trend .share", errors)
    assert shared.locator("#overview-mode").get_attribute("aria-pressed") == "true"
    assert shared.locator("#point-select").input_value() == earliest[1]
    shared.locator("#chart-detail button").first.click()
    assert shared.locator("#entry-audit-imagenet-01[open]").count() == 1
    shared.close()
    page.select_option("#period", "2020")
    assert page.evaluate("chart.points.length && chart.points.every(p => p.time >= 2020)")
    check_study(page)
    page.select_option("#period", "2010")
    assert page.evaluate("chart.points.some(p => p.row.id === 'audit-imagenet-01')")
    page.select_option("#period", "0")
    if mobile:
        assert page.locator("#point-strip .chip").count() == 5
        page.locator("#point-strip .chip").first.tap()
        assert page.locator("#chart-detail").is_visible()
        page.locator("#chart-detail button").last.tap()
        assert page.locator("#chart-detail").is_hidden()
    for mode, allowed in [("overview", ["human_reference", "human_mean", "gold_cutoff"]),
                          ("task", ["task_maximum"]), ("background", ["human_reference"]),
                          ("open", ["raw_metric"]), ("reference", ["human_mean", "gold_cutoff"])]:
        page.locator("#" + mode + "-mode").click()
        if mode == "open":
            assert page.locator("#series-controls").is_hidden()
            assert page.evaluate("chart.summary.projects") == 1
            assert page.evaluate("chart.points.every(p => p.row.reference_kind === 'raw_metric')")
            assert page.locator("#point-select option").count() == page.evaluate("chart.points.length + 1")
            check_plot_download(page)
            continue
        page.locator("#all-series").click()
        check_study(page)
        kinds = page.evaluate("[...new Set(chart.points.map(p => p.row.reference_kind))]")
        assert set(kinds) == set(allowed), (mode, kinds)
        assert page.locator("#background-key").is_visible() == (mode in ("overview", "background"))
        assert page.locator("#below-key").is_visible() == (mode in ("overview", "reference"))
        # Every point is available through the two-stage picker, including
        # snapshots and secondary tracks outside the highlighted selection.
        assert page.locator("#point-project").is_visible()
        assert page.evaluate("""() => {
            const scope = document.getElementById('point-project');
            const ids = [];
            for (const option of scope.options) {
                scope.value = option.value;
                scope.dispatchEvent(new Event('change'));
                for (const score of document.getElementById('point-select').options) {
                    if (score.value) ids.push(score.value);
                }
            }
            return ids.sort().join() === chart.points.map(p => p.row.id).sort().join();
        }""")
        page.locator("#clear-series").click()
        assert page.locator("#point-picker").is_hidden()
        assert page.locator("#save-plot").is_disabled()
        assert page.locator("#plot-study").is_hidden()
        page.locator("#featured").click()
    point = page.evaluate("() => { const {x,y} = chart.points[0]; return {x,y}; }")
    page.locator("#plot").click(position=point)
    assert page.locator("#chart-detail").is_visible()
    choice = page.locator("#point-select option").last.get_attribute("value")
    page.select_option("#point-select", choice)
    page.locator("#theme").click()
    assert page.locator("#point-select").input_value() == choice
    initial = page.viewport_size
    for width in (1200 if mobile else 375, initial["width"]):
        page.set_viewport_size({"width": width, "height": initial["height"]})
        page.wait_for_function("() => chart.summary.projects === (innerWidth <= 640 ? 5 : 12)")
        assert page.locator("#point-select").input_value() == choice
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    copy = copy_and_open(page, "#trend .share", errors)
    assert copy.locator("#reference-mode").get_attribute("aria-pressed") == "true"
    copy.set_viewport_size({"width": 1280 if mobile else 390, "height": 850})
    assert copy.locator("#point-select").input_value() == choice
    assert copy.locator("#chart-detail").is_visible()
    copy.locator("#chart-detail button").first.click()
    assert copy.locator(f'[id="entry-{choice}"]').get_attribute("open") is not None
    copy.close()


def check_presets(page, errors, mobile):
    page.locator("#overview-mode").click()
    ordered = ["imagenet", "squad", "mmlu", "imo", "arc-agi-2", "glue", "osworld", "simplebench",
               "charxiv", "gpqa", "hss", "ioi"]
    for size in (5, 9, 12):
        page.locator(f'[data-size="{size}"]').click()
        ids = page.locator("#point-strip .chip").evaluate_all("chips => chips.map(c => c.dataset.project)")
        assert ids == ordered[:size], ids
        assert page.evaluate("chart.summary.projects") == size
        assert page.evaluate("chart.points.some(p => p.row.date === '2010')")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert page.locator("#point-strip").evaluate("el => el.scrollHeight <= el.clientHeight + 1")
        assert page.evaluate("""() => chart.endLabels.every((a, i, labels) =>
            labels.slice(i + 1).every(b => a.right <= b.left || b.right <= a.left ||
                a.bottom <= b.top || b.bottom <= a.top))""")
    assert page.evaluate("chart.points.every(p => !secondaryTrack(p.row))")
    assert page.evaluate("chart.points.some(p => p.row.baseline === 'gpqa-extended-human')")
    assert page.evaluate("chart.points.some(p => p.row.baseline === 'hss-human' && p.below)")
    assert page.evaluate("chart.points.some(p => p.row.project === 'ioi' && p.row.reference_kind === 'gold_cutoff')")
    assert page.locator('#point-strip [data-project="gpqa"]').inner_text() == "GPQA Extended"
    assert "IOI" in page.locator("#series-note").inner_text()
    page.select_option("#point-select", "ioi-2024-o3-replay")
    assert page.evaluate("byId('chart-detail').textContent.includes(t('ioiRetest'))")
    page.locator("#all-series").click()
    assert page.evaluate("chart.summary.projects === eligible.overview.length && chart.summary.highlighted === 12")
    assert page.evaluate("chart.points.filter(p => secondaryTrack(p.row)).every(p => p.muted)")
    assert page.locator("#point-project").input_value() == "ioi"
    assert page.locator("#point-select").input_value() == "ioi-2024-o3-replay"
    check_plot_download(page)
    old = page.evaluate("chart.points.find(p => p.row.baseline === 'ioi-retro-2011').row.id")
    page.select_option("#point-select", old)
    assert page.evaluate("byId('chart-detail').textContent.includes(t('ioiArchive'))")
    page.fill("#series-search", "ClockBench")
    page.locator('#legend [data-project="clockbench"]').click()
    assert page.evaluate("chart.summary.highlighted === 13 && activePoint.row.project === 'clockbench'")
    page.locator("#earlierPoint").click()
    selected = page.locator("#point-select").input_value()
    page.locator('#point-strip [data-project="squad"] + button').click()
    for size in (5, 12):
        page.locator(f'[data-size="{size}"]').click()
        assert page.evaluate("chart.data.selected.has('clockbench') && !chart.data.selected.has('squad')")
    page.locator("#task-mode").click()
    page.locator("#overview-mode").click()
    assert page.evaluate("chart.data.selected.has('clockbench') && !chart.data.selected.has('squad')")
    page.select_option("#point-project", "clockbench")
    page.select_option("#point-select", selected)
    shared = copy_and_open(page, "#trend .share", errors)
    shared.set_viewport_size({"width": 1240 if mobile else 375, "height": 850})
    assert shared.locator('[data-size="12"]').get_attribute("aria-pressed") == "true"
    assert shared.locator("#all-series").get_attribute("aria-pressed") == "true"
    assert shared.evaluate("chart.data.selected.has('clockbench') && !chart.data.selected.has('squad')")
    assert shared.locator("#point-select").input_value() == selected
    shared.locator("#language").click()
    assert shared.locator("#point-select").input_value() == selected
    check_study(shared)
    shared.locator("#featured").click()
    assert shared.evaluate("chart.summary.projects === 12 && !chart.data.showAll")
    shared.close()
    page.locator("#featured").click()


def check_leaders(page, errors):
    def leaders(source):
        best = {}
        for row in source:
            if row["margin"] is None:
                continue
            prior = best.get(row["baseline"])
            if not prior or Decimal(row["margin"]) > Decimal(prior["margin"]):
                best[row["baseline"]] = row
        return [row for row in source if best.get(row["baseline"]) is row]

    def check_totals(best):
        reached = [row for row in best if row["status"] != "threshold_not_met"]
        counts = lambda rows: len({row["project"] for row in rows})
        expected = [[counts(reached), counts(best)], [len(reached), len(best)]]
        assert page.locator("#results #threshold-totals").is_visible()
        assert page.locator("#results #threshold-totals meter").evaluate_all(
            "meters => meters.map(m => [m.value, m.max])") == expected

    page.locator("#inspect-thresholds").click()
    assert page.locator("#threshold-best").is_checked()
    check_totals(leaders(ROWS))
    assert download(page, "json") == leaders(ROWS)
    page.select_option("#status", "threshold_not_met")
    check_totals(leaders(ROWS))
    unmet = [row for row in leaders(ROWS) if row["status"] == "threshold_not_met"]
    assert [row["id"] for row in download(page, "csv")] == [row["id"] for row in unmet]
    page.select_option("#evidence", "exclude_provider")
    eligible = leaders([row for row in ROWS if row["evidence"] != "provider"])
    check_totals(eligible)
    expected = [row for row in eligible if row["status"] == "threshold_not_met"]
    assert download(page, "json") == expected
    copy = copy_and_open(page, "#results .share", errors)
    assert copy.locator("#threshold-best").is_checked()
    assert copy.locator("#threshold-totals p").count() == 2
    assert download(copy, "json") == expected
    copy.close()
    page.locator("#reset-records").click()
    assert page.locator("#threshold-totals").is_hidden()
    page.select_option("#basis", "task_maximum")
    page.select_option("#status", "reference_only")
    page.locator("#threshold-best").check()
    assert page.locator("#basis").input_value() == ""
    assert page.locator("#status").input_value() == "all"
    assert download(page, "json") == leaders(ROWS)
    page.locator("#reset-records").click()
    assert not page.locator("#threshold-best").is_checked()


def check_documents(page, offline):
    for key, name in [("researchNotes", "RESEARCH.md"), ("fullMethod", "README.md"), ("openLeads", "candidates.md")]:
        link = page.locator(f'a[data-text="{key}"]')
        if not offline:
            assert link.get_attribute("href").endswith("/blob/main/" + name)
            continue
        with page.expect_download() as event:
            link.click()
        assert event.value.suggested_filename == name
        with TemporaryDirectory() as folder:
            path = Path(folder) / name
            event.value.save_as(path)
            assert path.read_bytes() == (ROOT / name).read_bytes()


def check_links(context, url, errors):
    legacy = open_page(context, url + "?series=imo,ioi#trend", errors)
    assert legacy.locator("#reference-mode").get_attribute("aria-pressed") == "true"
    assert legacy.evaluate("chart.points.every(p => p.row.reference_kind === 'gold_cutoff')")
    legacy.close()
    prior = open_page(context, url + "?period=2026#trend", errors)
    assert prior.locator("#period").input_value() == "2026"
    assert prior.locator("#period option").last.get_attribute("value") == ROWS[0]["date"][:4]
    prior.close()
    stale = open_page(context, url + "?group=invalid&series=removed&case=absent&entry=unknown"
                      "&record-project=missing&record-baseline=invalid&status=invalid#results", errors)
    assert stale.evaluate("chart.points.length > 0")
    assert stale.locator("#record-project").input_value() == ""
    assert stale.locator("#status").input_value() == "all"
    assert stale.locator("#case").input_value() == CASES[0]["id"]
    assert stale.locator("#results-heading").bounding_box()["y"] < 260
    stale.close()
    cleared = open_page(context, url + "?series=&view=task#trend", errors)
    assert cleared.locator("#point-picker").is_hidden()
    assert cleared.locator("#task-mode").get_attribute("aria-pressed") == "true"
    cleared.close()


def check_catalog(page, errors):
    for group in ["passed", "pending", "context", "all"]:
        page.locator(f'.metric-card[data-group="{group}"]').click()
        count = page.locator("#" + ("project" if group == "all" else group) + "-count").inner_text()
        assert page.evaluate("catalogScope.size") == int(count)
    page.locator(".threshold-count summary").first.click()
    page.locator(".threshold-count button").first.click()
    assert page.locator(".record[open]").count() > 0
    page.select_option("#context", "africa")
    page.select_option("#category", "多语言与文化")
    page.fill("#catalog-search", "AfriNameBench")
    assert page.locator("#catalog-list article").count() == 1
    page.locator("#inspect-selection").click()
    expected = [row for row in ROWS if row["project"] == "afrinamebench"]
    assert download(page, "json") == expected
    assert [row["id"] for row in download(page, "csv")] == [row["id"] for row in expected]
    page.select_option("#record-project", "afrinamebench")
    page.select_option("#record-baseline", "afrinamebench-hausa")
    page.select_option("#evidence", "exclude_provider")
    page.locator("#language").click()
    selected = [row for row in expected if row["baseline"] == "afrinamebench-hausa"]
    assert download(page, "json") == selected
    copy = copy_and_open(page, "#results .share", errors)
    assert copy.locator("#catalog-scope").is_checked()
    assert copy.locator("#record-baseline").input_value() == "afrinamebench-hausa"
    assert copy.locator("html").get_attribute("lang") == page.locator("html").get_attribute("lang")
    assert download(copy, "json") == selected
    copy.locator(".record summary").first.click()
    entry = copy_and_open(copy, ".record[open] .record-body button:last-child", errors)
    assert entry.locator(".record[open]").first.get_attribute("id") == "entry-" + selected[0]["id"]
    entry.close()
    copy.close()
    page.fill("#catalog-search", "no-such-benchmark-000")
    assert page.locator("#download-csv").is_disabled()
    assert page.locator("#inspect-selection").is_disabled()
    assert not page.locator("#record-project").input_value()
    assert not page.locator("#record-baseline").input_value()
    page.locator("#reset-catalog").click()
    page.locator("#reset-records").click()
    assert download(page, "json") == ROWS


def check_cases(page, errors):
    for case in CASES:
        page.select_option("#case", case["id"])
        matches = [row for row in ROWS if row["baseline"] == case["baselines"][0]
                   and row["evidence"] == case.get("evidence", "study")
                   and ("source" not in case or row["sources"][0].split("#")[0] == case["source"])]
        assert matches and page.locator(".score-bar").count() == 2 * len(matches), case["id"]
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), case["id"]
        if case["id"] == "time-horizon" and page.viewport_size["width"] < 640:
            assert page.locator(".comparison-info").bounding_box()["y"] < page.locator(".comparison-grid").bounding_box()["y"]
    page.select_option("#case", "charxiv-tools")
    assert page.locator(".score-bar").all_text_contents() == ["82.1%", "91.0%", "69.1%", "84.7%"]
    assert page.locator(".comparison-info strong").inner_text().strip() in ("Model provider report", "模型方报告")
    page.locator(".score-bar").nth(2).click()
    assert page.locator("#entry-charxiv-opus46-updated-apr[open]").count() == 1
    assert page.locator("#entry-charxiv-opus46-updated-apr .record-body button").count() == 2
    assert page.locator("#entry-charxiv-opus46-original .record-body button").count() == 1
    page.select_option("#case", "ioi-rounds")
    assert page.locator("#case-left").input_value() == "ioi-2025-gencorrect-1"
    assert page.locator("#case-right").input_value() == "ioi-2025-gencorrect-5"
    page.locator(".score-bar").nth(1).click()
    page.locator(".record[open] .record-body button").first.click()
    assert page.locator("#case-left").input_value() == "ioi-2025-gencorrect-1"
    assert page.locator("#case-right").input_value() == "ioi-2025-gencorrect-5"
    page.select_option("#case", "names")
    page.select_option("#case-left", "afrinamebench-oromo")
    page.select_option("#case-right", "afrinamebench-fulfulde")
    copy = copy_and_open(page, "#conditions .share", errors)
    assert copy.locator("#case-left").input_value() == "afrinamebench-oromo"
    assert copy.locator("#case-right").input_value() == "afrinamebench-fulfulde"
    copy.locator(".score-bar").first.click()
    assert copy.locator(".record[open]").last.get_attribute("id").startswith("entry-afrinamebench-oromo-")
    copy.close()


def main():
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        for width, lang, url in [(1440, "en", SITE), (375, "zh", BUNDLE.as_uri())]:
            mobile = width < 640
            errors = []
            context = browser.new_context(viewport={"width": width, "height": 850}, has_touch=mobile,
                                          color_scheme="dark" if mobile else "light", reduced_motion="reduce")
            context.route("**/*", serve_asset)
            page = open_page(context, url + "?lang=" + lang, errors)
            assert page.locator("#offline-download").is_visible() == (url == SITE)
            check_chart(page, errors, mobile)
            check_presets(page, errors, mobile)
            check_leaders(page, errors)
            check_catalog(page, errors)
            check_cases(page, errors)
            check_documents(page, url != SITE)
            check_links(context, url, errors)
            assert not errors, errors
            print(f"OK {width}px {lang}, {len(PROJECTS)} benchmarks, {len(ROWS)} scores, {len(CASES)} cases")
            context.close()
        browser.close()


if __name__ == "__main__":
    main()
