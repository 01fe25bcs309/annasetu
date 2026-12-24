// Annasetu backend: Express + SQLite (file: annasetu.db)
const express = require("express");
const { DatabaseSync } = require("node:sqlite");
const crypto = require("crypto");
const path = require("path");

const db = new DatabaseSync(process.env.DB_FILE || path.join(__dirname, "annasetu.db"));
db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
const transact = fn => (...a) => { db.exec("BEGIN"); try { const r = fn(...a); db.exec("COMMIT"); return r; } catch (e) { db.exec("ROLLBACK"); throw e; } };

// ---------- Schema ----------
db.exec(`
CREATE TABLE IF NOT EXISTS donors(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  phone TEXT NOT NULL,
  phone_key TEXT NOT NULL UNIQUE,
  area TEXT NOT NULL,
  pin_hash TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS ngos(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  person TEXT,
  phone TEXT NOT NULL,
  phone_key TEXT NOT NULL UNIQUE,
  area TEXT,
  people INTEGER,
  pin_hash TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS listings(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  donor_id INTEGER NOT NULL REFERENCES donors(id) ON DELETE CASCADE,
  food TEXT NOT NULL,
  meals INTEGER NOT NULL CHECK(meals > 0),
  expires INTEGER NOT NULL,                 -- ms since epoch
  status INTEGER NOT NULL DEFAULT 0 CHECK(status BETWEEN 0 AND 4),
  ngo_id INTEGER REFERENCES ngos(id) ON DELETE SET NULL,
  pickup_time INTEGER,                      -- ms since epoch
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions(
  token TEXT PRIMARY KEY,
  role TEXT NOT NULL CHECK(role IN ('d','n')),
  user_id INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_listings_status ON listings(status);
`);

// added by patch: time of each NGO request
try { db.exec("ALTER TABLE listings ADD COLUMN requested_at INTEGER"); }
catch (e) { if (!/duplicate column/i.test(e.message)) throw e; }

// ---------- Helpers ----------
const digits = p => String(p || "").replace(/\D/g, "");
const hashPin = pin => { const s = crypto.randomBytes(16).toString("hex"); return s + ":" + crypto.scryptSync(pin, s, 32).toString("hex"); };
const checkPin = (pin, stored) => {
  const [s, h] = stored.split(":");
  const a = Buffer.from(h, "hex"), b = crypto.scryptSync(String(pin), s, 32);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};
const clean = (v, max = 120) => String(v ?? "").trim().slice(0, max);
const fail = (res, code, error) => res.status(code).json({ error });
const validPhone = p => /^[0-9+ \-]{7,15}$/.test(p) && digits(p).length >= 7;
const validPin = p => /^[0-9]{4}$/.test(String(p));

function newSession(role, userId) {
  const token = crypto.randomBytes(24).toString("hex");
  db.prepare("INSERT INTO sessions(token,role,user_id,created_at) VALUES(?,?,?,?)").run(token, role, userId, Date.now());
  return token;
}
const sessionUser = (token, role) =>
  token ? db.prepare("SELECT user_id FROM sessions WHERE token=? AND role=?").get(token, role)?.user_id : undefined;

// simple brute-force guard: 5 failed logins per phone per 10 minutes
const fails = new Map();
function tooMany(key) { const f = (fails.get(key) || []).filter(t => Date.now() - t < 600000); fails.set(key, f); return f.length >= 5; }
const noteFail = key => fails.get(key).push(Date.now());

// ---------- Seed demo data ----------
if (db.prepare("SELECT COUNT(*) c FROM donors").get().c === 0) {
  const h = 3600000, n = Date.now(), pin = hashPin("1234");
  const ins = {
    d: db.prepare("INSERT INTO donors(name,type,phone,phone_key,area,pin_hash) VALUES(?,?,?,?,?,?)"),
    n: db.prepare("INSERT INTO ngos(name,person,phone,phone_key,area,people,pin_hash) VALUES(?,?,?,?,?,?,?)"),
    l: db.prepare("INSERT INTO listings(donor_id,food,meals,expires,status,ngo_id,pickup_time,created_at) VALUES(?,?,?,?,?,?,?,?)")
  };
  transact(() => {
    ins.d.run("Annapurna Mess", "Hostel / Mess", "9000000001", "9000000001", "Vidyanagar, Hubballi", pin);
    ins.d.run("Spice Garden", "Restaurant", "9000000002", "9000000002", "Deshpande Nagar, Hubballi", pin);
    ins.n.run("Hope Kitchen", "Demo", "9000000003", "9000000003", "Hubballi", 100, pin);
    ins.n.run("Seva Trust", "Demo", "9000000004", "9000000004", "Hubballi", 150, pin);
    ins.l.run(1, "Chapati and dal", 40, n + 4 * h, 0, null, null, n);
    ins.l.run(2, "Veg biryani and raita", 25, n + 3 * h, 0, null, null, n);
    ins.l.run(2, "Idli and chutney", 60, n - 20 * h, 4, 1, n - 21 * h, n - 24 * h);
    ins.l.run(1, "Rice and sambar", 120, n - 30 * h, 4, 2, n - 31 * h, n - 34 * h);
  })();
}

// ---------- App ----------
const app = express();
app.use(express.json({ limit: "20kb" }));
app.use(express.static(path.join(__dirname, "public")));

const needDonor = (req, res, next) => {
  const id = sessionUser(req.get("x-donor-token"), "d");
  if (!id) return fail(res, 401, "Log in as a donor first."); req.donor = id; next();
};
const needNgo = (req, res, next) => {
  const id = sessionUser(req.get("x-ngo-token"), "n");
  if (!id) return fail(res, 401, "Log in as an NGO first."); req.ngo = id; next();
};

// Everything the UI shows (no PINs / hashes). Also tells the UI who is logged in.
app.get("/api/state", (req, res) => {
  res.json({
    donors: db.prepare("SELECT id,name,type,phone,area FROM donors ORDER BY id").all(),
    ngos: db.prepare("SELECT id,name,person,phone,area,people FROM ngos ORDER BY id").all(),
    listings: db.prepare(`SELECT l.id, l.donor_id AS donor, l.food, l.meals, l.expires, l.status,
        l.ngo_id AS ngo, n.name AS org, n.phone AS phone, l.pickup_time AS time, l.requested_at AS requested, l.created_at AS created
      FROM listings l LEFT JOIN ngos n ON n.id=l.ngo_id ORDER BY l.id`).all(),
    donor: sessionUser(req.get("x-donor-token"), "d") || null,
    me: sessionUser(req.get("x-ngo-token"), "n") || null
  });
});

// ----- Registration & login -----
function register(role, table) {
  return (req, res) => {
    const b = req.body, phone = clean(b.phone, 15), name = clean(b.name), area = clean(b.area);
    if (!name || !area) return fail(res, 400, "Please fill in all fields.");
    if (!validPhone(phone)) return fail(res, 400, "Enter a valid phone number.");
    if (!validPin(b.pin)) return fail(res, 400, "PIN must be 4 digits.");
    if (db.prepare(`SELECT 1 FROM ${table} WHERE phone_key=?`).get(digits(phone)))
      return fail(res, 409, "This phone is already registered. Log in instead.");
    let id;
    if (role === "d") {
      const type = ["Restaurant", "Hostel / Mess", "Event / Wedding", "Individual"].includes(b.type) ? b.type : "Individual";
      id = db.prepare("INSERT INTO donors(name,type,phone,phone_key,area,pin_hash) VALUES(?,?,?,?,?,?)")
        .run(name, type, phone, digits(phone), area, hashPin(String(b.pin))).lastInsertRowid;
    } else {
      const people = Math.max(1, parseInt(b.people, 10) || 1);
      id = db.prepare("INSERT INTO ngos(name,person,phone,phone_key,area,people,pin_hash) VALUES(?,?,?,?,?,?,?)")
        .run(name, clean(b.person), phone, digits(phone), area, people, hashPin(String(b.pin))).lastInsertRowid;
    }
    res.json({ id, name, token: newSession(role, Number(id)) });
  };
}
function login(role, table) {
  return (req, res) => {
    const key = table + digits(req.body.phone);
    if (tooMany(key)) return fail(res, 429, "Too many attempts. Try again in a few minutes.");
    const u = db.prepare(`SELECT id,name,pin_hash FROM ${table} WHERE phone_key=?`).get(digits(req.body.phone));
    if (!u || !checkPin(req.body.pin, u.pin_hash)) { noteFail(key); return fail(res, 401, "Phone or PIN is incorrect."); }
    res.json({ id: u.id, name: u.name, token: newSession(role, u.id) });
  };
}
app.post("/api/donors/register", register("d", "donors"));
app.post("/api/donors/login", login("d", "donors"));
app.post("/api/ngos/register", register("n", "ngos"));
app.post("/api/ngos/login", login("n", "ngos"));
app.post("/api/logout", (req, res) => {
  const role = req.body.role === "n" ? "n" : "d";
  db.prepare("DELETE FROM sessions WHERE token=? AND role=?").run(req.get(role === "n" ? "x-ngo-token" : "x-donor-token") || "", role);
  res.json({ ok: true });
});

// ----- Listings (donor) -----
function listingBody(b) {
  const food = clean(b.food), meals = parseInt(b.meals, 10), expires = Number(b.expires);
  if (!food) return "Enter the food item(s).";
  if (!(meals >= 1 && meals <= 2000)) return "Meals must be between 1 and 2000.";
  if (!(expires > Date.now())) return "Choose a use-before time in the future.";
  return { food, meals, expires };
}
app.post("/api/listings", needDonor, (req, res) => {
  const v = listingBody(req.body); if (typeof v === "string") return fail(res, 400, v);
  const id = db.prepare("INSERT INTO listings(donor_id,food,meals,expires,status,created_at) VALUES(?,?,?,?,0,?)")
    .run(req.donor, v.food, v.meals, v.expires, Date.now()).lastInsertRowid;
  res.json({ id });
});
app.put("/api/listings/:id", needDonor, (req, res) => {
  const v = listingBody(req.body); if (typeof v === "string") return fail(res, 400, v);
  const r = db.prepare("UPDATE listings SET food=?,meals=?,expires=? WHERE id=? AND donor_id=? AND status=0")
    .run(v.food, v.meals, v.expires, req.params.id, req.donor);
  r.changes ? res.json({ ok: true }) : fail(res, 404, "This listing can no longer be edited.");
});
app.delete("/api/listings/:id", needDonor, (req, res) => {
  const r = db.prepare("DELETE FROM listings WHERE id=? AND donor_id=? AND status=0").run(req.params.id, req.donor);
  r.changes ? res.json({ ok: true }) : fail(res, 404, "This listing can no longer be deleted.");
});

// ----- Requests & status flow (NGO / donor) -----
app.post("/api/listings/:id/request", needNgo, (req, res) => {
  const tx = transact(() => {
    const l = db.prepare("SELECT * FROM listings WHERE id=?").get(req.params.id);
    const k = parseInt(req.body.meals, 10), at = Number(req.body.time), now = Date.now();
    if (!l || l.status !== 0 || l.expires <= now) return "This food is no longer available.";
    if (!(k >= 1 && k <= l.meals)) return `Choose between 1 and ${l.meals} meals.`;
    if (!(at > now && at <= l.expires)) return "Choose a valid pickup time before the use-before time.";
    if (k < l.meals) // partial request: leave the remainder available
      db.prepare("INSERT INTO listings(donor_id,food,meals,expires,status,created_at) VALUES(?,?,?,?,0,?)")
        .run(l.donor_id, l.food, l.meals - k, l.expires, l.created_at);
    db.prepare("UPDATE listings SET meals=?,ngo_id=?,pickup_time=?,requested_at=?,status=1 WHERE id=?").run(k, req.ngo, at, now, l.id);
  });
  const err = tx(); err ? fail(res, 409, err) : res.json({ ok: true });
});
// donor accepts (1→2); the receiving NGO marks picked up (2→3) and delivered (3→4)
app.post("/api/listings/:id/advance", (req, res) => {
  const l = db.prepare("SELECT * FROM listings WHERE id=?").get(req.params.id);
  if (!l || l.status < 1 || l.status > 3) return fail(res, 400, "Nothing to update.");
  const donor = sessionUser(req.get("x-donor-token"), "d"), ngo = sessionUser(req.get("x-ngo-token"), "n");
  const allowed = l.status === 1 ? donor === l.donor_id : ngo && ngo === l.ngo_id;
  if (!allowed) return fail(res, 403, "Only the " + (l.status === 1 ? "donor" : "receiving NGO") + " can update this.");
  db.prepare("UPDATE listings SET status=status+1 WHERE id=?").run(l.id);
  res.json({ status: l.status + 1 });
});
app.post("/api/listings/:id/cancel", needNgo, (req, res) => {
  const r = db.prepare("UPDATE listings SET status=0,ngo_id=NULL,pickup_time=NULL,requested_at=NULL WHERE id=? AND ngo_id=? AND status IN (1,2)")
    .run(req.params.id, req.ngo);
  r.changes ? res.json({ ok: true }) : fail(res, 400, "This request can no longer be cancelled.");
});

// housekeeping: drop sessions older than 30 days
setInterval(() => db.prepare("DELETE FROM sessions WHERE created_at<?").run(Date.now() - 30 * 864e5), 36e5).unref();

const PORT = process.env.PORT || 3000;
app.listen(PORT, "0.0.0.0", () => {
  console.log(`Annasetu running on port ${PORT}`);
});