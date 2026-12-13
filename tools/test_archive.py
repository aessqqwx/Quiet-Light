"""Exercise the real gallery in Chrome via its installed WebDriver.

Requires chrome/chromedriver, but no Python, npm or remote-service dependencies.
All navigation and test data stay on a loopback HTTP server.
"""
import contextlib
import functools
import http.server
import json
import os
from pathlib import Path
import shutil
import socket
import subprocess
import threading
import time
import urllib.error
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
PUBLISHED = ROOT / "docs"


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass


def poll(fn, seconds=15):
    deadline = time.monotonic() + seconds
    while time.monotonic() < deadline:
        result = fn()
        if result:
            return result
        time.sleep(0.1)
    raise AssertionError("Timed out waiting for browser state")


def free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def webdriver_binary():
    path = os.environ.get("CHROMEWEBDRIVER")
    if path and Path(path).is_dir():
        path = str(Path(path) / "chromedriver")
    return shutil.which("chromedriver") or path


class Driver:
    def __init__(self, port):
        self.url = f"http://127.0.0.1:{port}"
        self.session = None
        self.load_id = 0

    def call(self, method, path, data=None, *, session=True):
        address = self.url
        if session:
            address += f"/session/{self.session}"
        req = urllib.request.Request(
            address + path,
            data=json.dumps(data).encode() if data is not None else None,
            headers={"Content-Type": "application/json"},
            method=method,
        )
        try:
            with urllib.request.urlopen(req, timeout=30) as response:
                return json.load(response).get("value")
        except urllib.error.HTTPError as error:
            # Report only the test error, never page content or credentials.
            info = json.load(error).get("value", {})
            raise AssertionError(f"WebDriver {method} {path}: {info.get('message', '')}") from error

    def start(self):
        result = self.call("POST", "/session", {"capabilities": {
            "alwaysMatch": {
                "browserName": "chrome",
                "goog:chromeOptions": {"args": [
                    "--headless=new", "--no-sandbox", "--disable-dev-shm-usage",
                    "--disable-gpu", "--disable-background-timer-throttling",
                ]},
                "goog:loggingPrefs": {"browser": "ALL"},
            }
        }}, session=False)
        self.session = result["sessionId"]

    def js(self, script, *args):
        return self.call("POST", "/execute/sync", {"script": script, "args": list(args)})

    def cdp(self, command, **params):
        return self.call("POST", "/goog/cdp/execute", {"cmd": command, "params": params})

    def load(self, url, width, height, reduced):
        self.cdp("Emulation.setDeviceMetricsOverride", width=width, height=height,
                 deviceScaleFactor=1, mobile=width <= 760)
        self.cdp("Emulation.setEmulatedMedia", features=[
            {"name": "prefers-reduced-motion", "value": "reduce" if reduced else "no-preference"}
        ])
        self.load_id += 1
        page, fragment = url.split("#", 1)
        self.call("POST", "/url", {"url": f"{page}?qa={self.load_id}#{fragment}"})
        poll(lambda: self.js("""
            return document.documentElement.classList.contains('ready')
              && document.querySelector('#archive-toggle')?.getAttribute('aria-expanded')==='true'
              && document.querySelector('#archive-progress')?.textContent!=='';
        """))
        self.js("return document.fonts.status")
        poll(lambda: self.js("return document.fonts.status==='loaded'"))
        assert self.js("return innerWidth") == width, "Unexpected responsive viewport width"

    def click(self, selector):
        self.js("const el=document.querySelector(arguments[0]); if(!el||el.hidden)throw Error('Control unavailable'); el.click();", selector)

    def language(self, lang):
        if self.js("return document.documentElement.lang") != lang:
            self.click("#language")
        assert self.js("return document.documentElement.lang") == lang

    def close(self):
        if self.session:
            with contextlib.suppress(Exception):
                self.call("DELETE", "")
            self.session = None

    def errors(self):
        logs = self.call("POST", "/log", {"type": "browser"}) or []
        return [line["message"] for line in logs if line.get("level") == "SEVERE"
                and ("Uncaught" in line["message"] or "Content Security Policy" in line["message"])]


SNAPSHOT = r"""
const visible=[...document.querySelectorAll('#archive-grid .photo:not([hidden])')];
const grid=document.querySelector('#archive-grid');
return {
  ids: visible.map(a=>a.dataset.photo),
  count: document.querySelector('#archive-progress').textContent,
  moreHidden: document.querySelector('#archive-more').hidden,
  moreLabel: document.querySelector('#archive-more span:last-child').textContent,
  collapseHidden: document.querySelector('#archive-collapse').hidden,
  cards: visible.map(a=>{
    const r=a.getBoundingClientRect(),l=a.querySelector('.label'),lr=l.getBoundingClientRect();
    return {id:a.dataset.photo, top:r.top+scrollY,left:r.left,height:r.height,
      labelHeight:lr.height,lineHeight:parseFloat(getComputedStyle(l).lineHeight)};
  }),
  columns:getComputedStyle(grid).gridTemplateColumns.split(/\s+/).length,
  scrollY
};
"""


def snapshot(driver, count, total):
    state = driver.js(SNAPSHOT)
    assert len(state["ids"]) == count and state["count"] == f"{count} / {total}", state["count"]
    remaining = total - count
    assert state["moreHidden"] == (remaining == 0)
    assert state["collapseHidden"] == (count <= 8)
    assert state["moreLabel"] == f"+{min(12, remaining)}"
    return state


def assert_caption_reserve(state, lines):
    for card in state["cards"]:
        expect = card["lineHeight"] * lines
        assert abs(card["labelHeight"] - expect) <= 1.1, (card["id"], card["labelHeight"], expect)


def observe_hidden(driver):
    driver.js("""
      window.archiveObserver?.disconnect();window.archiveMutations=[];
      window.archiveObserver=new MutationObserver(records=>{
        for(const r of records)if(r.target.matches('#archive-grid .photo'))
           window.archiveMutations.push(r.target.dataset.photo);
      });
      window.archiveObserver.observe(document.querySelector('#archive-grid'),
        {subtree:true,attributes:true,attributeFilter:['hidden']});
    """)


def more_click(driver, current, total, lines):
    old = snapshot(driver, current, total)
    driver.js("""
      const b=document.querySelector('#archive-more');
      b.scrollIntoView({block:'center',behavior:'instant'});b.focus({preventScroll:true});
    """)
    time.sleep(0.18)
    before_y = driver.js("return scrollY")
    observe_hidden(driver)
    driver.click("#archive-more")
    next_count = min(total, current + 12)
    after = snapshot(driver, next_count, total)
    assert after["ids"][:current] == old["ids"], "Existing cards reordered"
    assert sorted(driver.js("return window.archiveMutations")) == sorted(after["ids"][current:]), \
        "Already visible or unrelated cards had their hidden attribute rewritten"
    # Existing cards retain their row positions, even when filling a partial row.
    for a, b in zip(old["cards"], after["cards"][:current]):
        assert max(abs(a[k]-b[k]) for k in ("top", "left", "height")) <= 1.5, (a["id"], a, b)
    assert_caption_reserve(after, lines)
    time.sleep(0.18)
    after_y = driver.js("return scrollY")
    assert abs(after_y - before_y) <= 2, f"Scroll jumped after Show more: {before_y} → {after_y}"
    return next_count


def caption_fixture(driver, lines):
    # Controlled one-, two- and three-line labels; restore the exact real titles.
    result = driver.js("""
      const labels=[...document.querySelectorAll('#archive-grid .photo:not([hidden]) .label')].slice(0,3);
      const memory=labels.map(l=>l.firstElementChild.textContent);
      const n=arguments[0];
      labels.forEach((l,i)=>{
        const span=l.firstElementChild;
        span.replaceChildren();
        for(let j=0;j<Math.min(i+1,n);j++){
          if(j)span.append(document.createElement('br'));
          span.append(document.createTextNode('Test'));
        }
      });
      const heights=labels.map(l=>Math.abs(l.getBoundingClientRect().height-parseFloat(getComputedStyle(l).lineHeight)*n));
      labels.forEach((l,i)=>l.firstElementChild.textContent=memory[i]);
      return heights;
    """, lines)
    assert max(result) <= 1.1, "One-, two- and three-line labels do not reserve equal space"


def check_layout(driver, url):
    for width, height in [(320, 568), (390, 844), (768, 1024), (1440, 900)]:
        expected_cols = 2 if width <= 760 else 3 if width <= 1024 else 4
        lines = 3 if width <= 760 else 2
        for lang in ("ru", "en"):
            driver.load(url, width, height, True)
            driver.language(lang)
            total = driver.js("return document.querySelectorAll('#archive-grid .photo').length")
            state = snapshot(driver, 8, total)
            assert state["columns"] == expected_cols
            assert_caption_reserve(state, lines)
            caption_fixture(driver, lines)
            count = 8
            checkpoints = [count]
            while count < total:
                count = more_click(driver, count, total, lines)
                checkpoints.append(count)
            driver.click("#archive-collapse")
            snapshot(driver, 8, total)
            # This gallery currently has exactly eight Motion photos. If that
            # changes, the same test exercises pagination and collapse too.
            for _ in range(3):
                driver.click('[data-archive-filter="motion"]')
                motion_total = driver.js("return document.querySelectorAll('#archive-grid [data-topic=motion]').length")
                count = min(8, motion_total)
                snapshot(driver, count, motion_total)
                while count < motion_total:
                    count = more_click(driver, count, motion_total, lines)
                if count > 8:
                    driver.click("#archive-collapse")
                    snapshot(driver, 8, motion_total)
                driver.click("#archive-toggle")
                assert driver.js("return document.querySelector('#archive-details').hidden")
                driver.click("#archive-toggle")
                snapshot(driver, min(8, motion_total), motion_total)
                driver.click('[data-archive-filter="all"]')
                snapshot(driver, 8, total)
            # Also exercise a genuinely expandable, filtered group.
            driver.click('[data-archive-filter="nature"]')
            nature_total = driver.js("return document.querySelectorAll('#archive-grid [data-topic=nature]').length")
            count = min(8, nature_total)
            snapshot(driver, count, nature_total)
            while count < nature_total:
                count = more_click(driver, count, nature_total, lines)
            if count > 8:
                driver.click("#archive-collapse")
                snapshot(driver, 8, nature_total)
            assert driver.js("return document.documentElement.scrollWidth<=innerWidth+1")
            featured = driver.js("""
              return [...document.querySelectorAll('.story .photo')].every(a=>{
                const r=a.getBoundingClientRect(),l=a.querySelector('.label').getBoundingClientRect();
                return l.bottom<=r.bottom+1 && l.top>=r.top;
              });
            """)
            assert featured, "A featured caption escaped its card"
            assert not driver.errors(), "JavaScript or CSP failure"
            print(f"PASS {width}x{height} {lang.upper()} archive: {' → '.join(map(str, checkpoints))}; "
                  f"{expected_cols} columns, {lines}-line reserve, Motion and Nature filters", flush=True)


def check_reveal(driver, url):
    driver.load(url, 390, 844, False)
    driver.language("ru")
    # Put the first photo well inside the viewport, so its one-time reveal ends.
    driver.js("document.querySelector('#archive-grid .photo').scrollIntoView({block:'center',behavior:'instant'})")
    fully_revealed = """
      const a=document.querySelector('#archive-grid .photo');
      return a.querySelector('.crop').style.clipPath==='none'&&a.querySelector('.label').style.opacity==='1';
    """
    poll(lambda: driver.js(fully_revealed), seconds=12)
    total=driver.js("return document.querySelectorAll('#archive-grid .photo').length")
    assert more_click(driver, 8, total, 3) == 20
    assert driver.js(fully_revealed), "Show more replayed an existing archive card"
    driver.click("#archive-collapse")
    snapshot(driver, 8, total)
    assert driver.js(fully_revealed), "Collapse reset a previously seen photo"
    driver.js("scrollTo({top:0,behavior:'instant'})")
    time.sleep(0.3)
    for _ in range(3):
        driver.click('[data-archive-filter="motion"]')
        assert driver.js("return document.querySelector('#archive-grid .photo').hidden")
        time.sleep(0.12)
        driver.click('[data-archive-filter="all"]')
        assert driver.js(fully_revealed), "Previously revealed archive card replayed its wipe"
        driver.click("#archive-toggle")
        driver.click("#archive-toggle")
        assert driver.js(fully_revealed), "Closing and reopening the archive reset reveal progress"
    assert not driver.errors(), "JavaScript or CSP failure during motion test"
    print("PASS 390px animated: stable pagination/collapse and retained reveal through three filter/reopen cycles", flush=True)


def main():
    binary = webdriver_binary()
    if not binary:
        raise SystemExit("ChromeDriver is required (installed on GitHub's Ubuntu runner).")
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0),
        functools.partial(QuietHandler, directory=str(PUBLISHED)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    address = f"http://127.0.0.1:{server.server_port}/#archive"
    port = free_port()
    driver = Driver(port)
    with subprocess.Popen([binary, f"--port={port}", "--allowed-ips=127.0.0.1"],
                          stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL) as service:
        try:
            def started():
                try:
                    return driver.call("GET", "/status", session=False)
                except OSError:
                    return False
            poll(started)
            driver.start()
            check_layout(driver, address)
            check_reveal(driver, address)
        finally:
            driver.close()
            service.terminate()
            with contextlib.suppress(subprocess.TimeoutExpired):
                service.wait(timeout=5)
            server.shutdown()


if __name__ == "__main__":
    main()
