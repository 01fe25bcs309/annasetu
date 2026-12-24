# AnnaSetu (Windows 11 Ready)

AnnaSetu connects donors of surplus food (restaurants, hostels/messes, events, and individuals) with NGOs and community kitchens.

It uses:
- **Backend:** Node.js + Express + built-in SQLite (`node:sqlite` with `DatabaseSync`)
- **Frontend:** Plain HTML, CSS, and JavaScript (`public/`) with English, Hindi, and Kannada support
- **Tests:** Python + `pytest` + Selenium WebDriver (Chrome)

> **Important:** Do **not** install `better-sqlite3`. This project uses Node.js's built-in `node:sqlite` module, which works natively on Node.js 24 (and Node.js 22.5+).

---

## Project Structure

```text
annasetu/
├── server.js               # Express backend + SQLite schema & demo data
├── package.json            # Node.js config (Express only)
├── package-lock.json       # Locked npm dependency versions
├── public/
│   ├── index.html          # Main web page
│   ├── app.js              # Frontend logic & API calls
│   ├── i18n.js             # English / Hindi / Kannada translations
│   └── style.css           # Styles (includes [hidden] CSS fix)
├── tests/
│   ├── conftest.py         # Isolated test server + Chrome WebDriver setup
│   ├── test_01_homepage.py
│   ├── test_02_language_selector.py
│   ├── test_03_donor_login.py
│   ├── test_04_ngo_login.py
│   ├── test_05_food_listings.py
│   ├── test_06_search_and_filter.py
│   ├── test_07_donor_registration.py
│   ├── test_08_ngo_registration.py
│   ├── test_09_listing_request_workflow.py
│   └── test_10_logout.py
├── pytest.ini              # pytest configuration
├── requirements.txt        # Python dependencies (selenium, pytest)
└── README.md               # This guide
```

---

## What Changed From the Original Project

1. **`package.json`**: Removed unused `better-sqlite3` (avoids native build errors on Windows + Node.js 24). Kept `express` and `"start": "node server.js"`.
2. **`public/style.css`**: Added `[hidden]{display:none!important}` right after `*{box-sizing:border-box}` because `form { display: grid; }` previously overrode the HTML `hidden` attribute, leaving login forms visible even after logging in.
3. **Added Selenium + `pytest` test suite**: 10 separate test files covering 12 test cases across all main flows.

---

## Prerequisites (Windows 11)

- **Node.js 24+** (tested in Linux environment with Node.js v22.23.5; Windows target: v24.21.0)
- **Python 3.10+** (Windows target: 3.14.3)
- **Google Chrome** installed

Check your versions in PowerShell:

```powershell
node -v
npm -v
python --version
```

---

## 1. Extract and Open the Project

1. Right-click `AnnaSetu_Windows_Ready.zip` → **Extract All...**
2. Open the extracted folder in **VS Code** (or **Antigravity**).
3. Open a terminal (**PowerShell**) inside that folder (where `server.js` and `package.json` are located).

---

## 2. Install Node.js Dependencies

```powershell
npm install
```

This installs Express (into a new `node_modules` folder). It does **not** compile any native SQLite binaries.

---

## 3. Start the Application (Auto-Creates `annasetu.db`)

```powershell
npm start
```

What happens automatically on first run:
- Express starts at **`http://localhost:3000`**.
- `server.js` automatically creates **`annasetu.db`** right in the project root folder (along with `annasetu.db-wal` and `annasetu.db-shm` while running, because WAL mode is enabled).
- All **4 tables** are created automatically:
  - `donors`
  - `ngos`
  - `listings`
  - `sessions`
- Demo data is seeded automatically if the `donors` table is empty.

Open **`http://localhost:3000`** in Google Chrome. Keep the terminal running while using the app. Press `Ctrl+C` to stop the server.

### Demo Login Credentials

| Role | Name | Phone | PIN |
| --- | --- | --- | --- |
| Donor | Annapurna Mess | `9000000001` | `1234` |
| Donor | Spice Garden | `9000000002` | `1234` |
| NGO | Hope Kitchen | `9000000003` | `1234` |
| NGO | Seva Trust | `9000000004` | `1234` |

*(No personal session tokens or pre-existing database file are included in this ZIP—your laptop creates a fresh database on first start.)*

---

## 4. Inspect `annasetu.db` Tables and Records

After starting the app at least once, you can inspect the SQLite database directly from PowerShell using Python (no extra install needed):

```powershell
python -c "import sqlite3; c=sqlite3.connect('annasetu.db'); print('Tables:', [r[0] for r in c.execute(\"SELECT name FROM sqlite_master WHERE type='table'\")]); [print(f'\n--- {t} ---', *c.execute(f'SELECT * FROM {t}'), sep='\n') for t in ('donors','ngos','listings','sessions')]"
```

You can also open `annasetu.db` visually with the free **DB Browser for SQLite** app (`File` → `Open Database` → select `annasetu.db` → `Browse Data`).

---

## 5. Install Python Dependencies & Run Selenium Tests

Open a **PowerShell** terminal in the project root folder (you do **not** need `npm start` running first—`tests/conftest.py` starts an isolated Express server automatically with a temporary SQLite database so your real `annasetu.db` stays clean):

```powershell
python -m pip install -r requirements.txt
pytest -v
```

### Useful Test Commands

- **Run and watch Chrome visibly (headed mode):**
  ```powershell
  pytest -v --headed
  ```
- **Run a single test file:**
  ```powershell
  pytest tests/test_03_donor_login.py -v
  ```
- **Run against an already-running server instead of a temporary test DB:**
  ```powershell
  $env:ANNASETU_BASE_URL = "http://localhost:3000"
  pytest -v
  ```
  *(To clear that variable later: `Remove-Item Env:ANNASETU_BASE_URL`)*

Selenium 4's built-in **Selenium Manager** automatically downloads the matching ChromeDriver for your installed Google Chrome version.

---

## Verification Status

- **Linux verification completed:** All **12** Selenium tests passed in `21.31s` (`Node.js v22.23.5`, `Python 3.12.16`, headless Google Chrome).
- **Windows 11:** This package is prepared to be Windows-compatible, but the tests have **not** been executed on Windows 11 yet. Run `npm install`, `npm start`, and `pytest -v` on your laptop to confirm.

---

## Known Minor Notes

- **`/favicon.ico` 404:** The app does not include a favicon file, so browsers log a harmless `404` for `/favicon.ico`. The homepage test ignores this.
- **Toast overlap in `public/app.js`:** Triggering two toast messages within 2.4 seconds can let the first timer hide the second toast early (text still updates). Left unchanged to preserve the original app behavior.
