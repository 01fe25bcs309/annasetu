import os
import socket
import subprocess
import time
import urllib.request
from pathlib import Path

import pytest
from selenium import webdriver
from selenium.webdriver.chrome.options import Options
from selenium.webdriver.common.by import By
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.support.ui import WebDriverWait

PROJECT_ROOT = Path(__file__).resolve().parent.parent


def _find_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def _wait_for_server(url: str, timeout: float = 15.0) -> None:
    deadline = time.time() + timeout
    last_error = None
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=2) as resp:
                if resp.status == 200:
                    return
        except Exception as exc:
            last_error = exc
            time.sleep(0.2)
    raise RuntimeError(f"Server did not start at {url} within {timeout}s: {last_error}")


def pytest_addoption(parser):
    parser.addoption(
        "--headed",
        action="store_true",
        default=False,
        help="Run Chrome in visible window mode instead of headless mode.",
    )


@pytest.fixture(scope="session")
def base_url(tmp_path_factory):
    """
    Start an isolated AnnaSetu Express server backed by a temporary SQLite DB
    so tests never pollute the real annasetu.db.

    Set ANNASETU_BASE_URL in the environment to test an already-running server instead.
    """
    external_url = os.environ.get("ANNASETU_BASE_URL")
    if external_url:
        _wait_for_server(external_url.rstrip("/") + "/api/state")
        yield external_url.rstrip("/")
        return

    port = _find_free_port()
    db_file = tmp_path_factory.mktemp("annasetu_db") / "annasetu_test.db"
    env = os.environ.copy()
    env["PORT"] = str(port)
    env["DB_FILE"] = str(db_file)

    proc = subprocess.Popen(
        ["node", "server.js"],
        cwd=str(PROJECT_ROOT),
        env=env,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
    )

    url = f"http://127.0.0.1:{port}"
    try:
        _wait_for_server(url + "/api/state", timeout=15.0)
        yield url
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()
            proc.wait(timeout=5)


@pytest.fixture(scope="session")
def driver(request):
    """Launch Chrome via Selenium Manager (works on Windows 11 and Linux)."""
    headed = request.config.getoption("--headed") or os.environ.get("HEADLESS") == "0"
    options = Options()
    if not headed:
        options.add_argument("--headless=new")
    options.add_argument("--no-sandbox")
    options.add_argument("--disable-dev-shm-usage")
    options.add_argument("--window-size=1280,900")
    options.add_experimental_option(
        "prefs",
        {
            "credentials_enable_service": False,
            "profile.password_manager_enabled": False,
            "profile.password_manager_leak_detection": False,
        },
    )
    options.set_capability("goog:loggingPrefs", {"browser": "SEVERE"})

    browser = webdriver.Chrome(options=options)
    browser.implicitly_wait(0)
    try:
        yield browser
    finally:
        browser.quit()


@pytest.fixture()
def app(driver, base_url):
    """Open a clean app session with localStorage cleared and a fresh page reload."""
    driver.get(base_url + "/#home")
    driver.execute_script("localStorage.clear(); sessionStorage.clear();")
    driver.get(base_url + "/")
    driver.execute_script("location.hash = '#home';")
    driver.refresh()
    wait = WebDriverWait(driver, 10)
    wait.until(EC.visibility_of_element_located((By.CSS_SELECTOR, "#v-home h1")))
    wait.until(
        lambda d: d.find_element(By.ID, "stats").find_elements(By.CLASS_NAME, "stat")
    )
    yield driver


def wait_for(driver, timeout: float = 10.0) -> WebDriverWait:
    return WebDriverWait(driver, timeout)


def nav_to(driver, section: str) -> None:
    """Click a top navigation link and wait for its section to become visible."""
    link = driver.find_element(By.CSS_SELECTOR, f'nav a[data-v="{section}"]')
    link.click()
    wait_for(driver).until(EC.visibility_of_element_located((By.ID, f"v-{section}")))


def wait_for_toast(driver, expected_substring: str, timeout: float = 10.0) -> str:
    def _match(d):
        # Use textContent because overlapping toast timers in app.js can clear .show early
        text = (d.find_element(By.ID, "toast").get_attribute("textContent") or "").strip()
        return text if expected_substring.lower() in text.lower() else False

    return wait_for(driver, timeout).until(_match)


def login_donor(driver, phone: str = "9000000001", pin: str = "1234") -> None:
    nav_to(driver, "donate")
    form = wait_for(driver).until(EC.visibility_of_element_located((By.ID, "dlogin-form")))
    phone_input = form.find_element(By.NAME, "phone")
    pin_input = form.find_element(By.NAME, "pin")
    phone_input.clear()
    phone_input.send_keys(phone)
    pin_input.clear()
    pin_input.send_keys(pin)
    form.find_element(By.CSS_SELECTOR, 'button[type="submit"]').click()
    wait_for(driver).until(EC.visibility_of_element_located((By.ID, "dme")))


def login_ngo(driver, phone: str = "9000000003", pin: str = "1234") -> None:
    nav_to(driver, "ngo")
    form = wait_for(driver).until(EC.visibility_of_element_located((By.ID, "login-form")))
    phone_input = form.find_element(By.NAME, "phone")
    pin_input = form.find_element(By.NAME, "pin")
    phone_input.clear()
    phone_input.send_keys(phone)
    pin_input.clear()
    pin_input.send_keys(pin)
    form.find_element(By.CSS_SELECTOR, 'button[type="submit"]').click()
    wait_for(driver).until(lambda d: d.current_url.endswith("#food"))
    wait_for(driver).until(EC.visibility_of_element_located((By.ID, "v-food")))


def set_datetime_local(driver, element, hours_from_now: float = 3.0) -> None:
    driver.execute_script(
        """
        const el = arguments[0];
        const dt = new Date(Date.now() + arguments[1] * 3600000);
        const pad = n => String(n).padStart(2, '0');
        el.value = `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        """,
        element,
        hours_from_now,
    )
