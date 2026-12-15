require("dotenv").config();

const path = require("path");
const crypto = require("crypto");
const express = require("express");
const session = require("express-session");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const Database = require("better-sqlite3");

const app = express();
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === "production";

if (!process.env.SESSION_SECRET) {
  console.error("Missing SESSION_SECRET. Copy .env.example to .env and configure it.");
  process.exit(1);
}

if (isProduction) app.set("trust proxy", 1);

const db = new Database(path.join(__dirname, "data", "the-palace.db"));
db.pragma("journal_mode = WAL");
db.exec(`
  CREATE TABLE IF NOT EXISTS employees (
    discord_id TEXT PRIMARY KEY,
    username TEXT NOT NULL,
    display_name TEXT,
    role_name TEXT NOT NULL DEFAULT 'Employee',
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS shifts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    discord_id TEXT NOT NULL,
    started_at TEXT NOT NULL,
    ended_at TEXT,
    note TEXT
  );
  CREATE TABLE IF NOT EXISTS tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT,
    assigned_to TEXT,
    status TEXT NOT NULL DEFAULT 'Čeká',
    due_at TEXT,
    created_by TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS finance_transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    type TEXT NOT NULL,
    category TEXT NOT NULL,
    amount REAL NOT NULL,
    note TEXT,
    created_by TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS inventory (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    quantity REAL NOT NULL DEFAULT 0,
    minimum_quantity REAL NOT NULL DEFAULT 1,
    unit TEXT NOT NULL DEFAULT 'ks',
    updated_by TEXT,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS reservations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_name TEXT NOT NULL,
    contact TEXT,
    reservation_date TEXT NOT NULL,
    reservation_time TEXT NOT NULL,
    party_size INTEGER NOT NULL,
    notes TEXT,
    status TEXT NOT NULL DEFAULT 'Nová',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_name TEXT NOT NULL,
    items_json TEXT NOT NULL,
    total REAL NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'Nová',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS audit_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actor_id TEXT NOT NULL,
    action TEXT NOT NULL,
    details TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
`);

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "https://fonts.googleapis.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com"],
      imgSrc: ["'self'", "data:", "https:"],
      connectSrc: ["'self'", "https://discord.com"]
    }
  }
}));
app.use(express.urlencoded({ extended: false }));
app.use(express.json({ limit: "100kb" }));
app.use(session({
  name: "palace.sid",
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: "lax",
    secure: isProduction,
    maxAge: 8 * 60 * 60 * 1000
  }
}));

app.use(express.static(path.join(__dirname, "public")));

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30 });
app.use("/auth", authLimiter);

function audit(actorId, action, details = "") {
  db.prepare("INSERT INTO audit_log (actor_id, action, details) VALUES (?, ?, ?)")
    .run(actorId, action, details);
}

function requireAuth(req, res, next) {
  if (!req.session.user) return res.status(401).json({ error: "Pro pokračování se přihlas přes Discord." });
  next();
}

function requireManagement(req, res, next) {
  const role = req.session.user?.staffRole;
  if (!["Owner", "Co-Owner", "General Manager", "Manager"].includes(role)) {
    return res.status(403).json({ error: "K této části nemáš oprávnění." });
  }
  next();
}

app.get("/auth/discord", (req, res) => {
  const required = ["DISCORD_CLIENT_ID", "DISCORD_CLIENT_SECRET", "DISCORD_REDIRECT_URI", "DISCORD_GUILD_ID", "DISCORD_ALLOWED_ROLE_IDS"];
  if (required.some(key => !process.env[key])) {
    return res.status(503).send("Discord přihlášení zatím není nakonfigurované. Doplň údaje do .env.");
  }
  const state = crypto.randomBytes(24).toString("hex");
  req.session.oauthState = state;
  const params = new URLSearchParams({
    client_id: process.env.DISCORD_CLIENT_ID,
    redirect_uri: process.env.DISCORD_REDIRECT_URI,
    response_type: "code",
    scope: "identify guilds.members.read",
    state
  });
  res.redirect(`https://discord.com/oauth2/authorize?${params.toString()}`);
});

app.get("/auth/discord/callback", async (req, res) => {
  try {
    if (!req.query.code || !req.query.state || req.query.state !== req.session.oauthState) {
      return res.status(400).send("Neplatný nebo vypršelý OAuth požadavek.");
    }
    delete req.session.oauthState;

    const tokenResponse = await fetch("https://discord.com/api/oauth2/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: process.env.DISCORD_CLIENT_ID,
        client_secret: process.env.DISCORD_CLIENT_SECRET,
        grant_type: "authorization_code",
        code: String(req.query.code),
        redirect_uri: process.env.DISCORD_REDIRECT_URI
      })
    });
    if (!tokenResponse.ok) throw new Error("Discord token exchange failed");
    const token = await tokenResponse.json();

    const headers = { Authorization: `Bearer ${token.access_token}` };
    const [userResponse, memberResponse] = await Promise.all([
      fetch("https://discord.com/api/users/@me", { headers }),
      fetch(`https://discord.com/api/users/@me/guilds/${process.env.DISCORD_GUILD_ID}/member`, { headers })
    ]);
    if (!userResponse.ok || !memberResponse.ok) {
      return res.status(403).send("Nemáš přístup na Discord server The Palace nebo nebylo možné ověřit členství.");
    }

    const discordUser = await userResponse.json();
    const member = await memberResponse.json();
    const allowedRoleIds = process.env.DISCORD_ALLOWED_ROLE_IDS.split(",").map(x => x.trim()).filter(Boolean);
    const matchingRole = (member.roles || []).find(id => allowedRoleIds.includes(id));
    if (!matchingRole) return res.status(403).send("Tvůj Discord účet nemá potřebnou roli pro přístup do portálu.");

    // Map Discord role IDs to application permissions using server-side configuration.
    // Replace these example mappings with the actual role IDs from your Discord server.
    const roleMap = (process.env.DISCORD_ROLE_MAP || "").split(",").map(x => x.trim()).filter(Boolean);
    const mapped = roleMap.map(item => item.split(":")).find(([id]) => id === matchingRole);
    const staffRole = mapped?.[1] || "Employee";

    req.session.user = {
      id: discordUser.id,
      username: discordUser.username,
      displayName: discordUser.global_name || discordUser.username,
      avatar: discordUser.avatar,
      staffRole
    };

    db.prepare(`
      INSERT INTO employees (discord_id, username, display_name, role_name)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(discord_id) DO UPDATE SET
        username=excluded.username,
        display_name=excluded.display_name,
        role_name=excluded.role_name
    `).run(discordUser.id, discordUser.username, discordUser.global_name || discordUser.username, staffRole);

    audit(discordUser.id, "Discord login", `Role: ${staffRole}`);
    res.redirect("/portal/");
  } catch (error) {
    console.error(error);
    res.status(500).send("Přihlášení se nepodařilo. Zkus to prosím znovu.");
  }
});

app.post("/auth/logout", requireAuth, (req, res) => {
  req.session.destroy(() => res.redirect("/"));
});

app.get("/api/me", requireAuth, (req, res) => res.json({ user: req.session.user }));

app.get("/api/management/summary", requireAuth, requireManagement, (req, res) => {
  const employees = db.prepare("SELECT COUNT(*) AS count FROM employees WHERE active=1").get().count;
  const openTasks = db.prepare("SELECT COUNT(*) AS count FROM tasks WHERE status != 'Hotovo'").get().count;
  const lowStock = db.prepare("SELECT COUNT(*) AS count FROM inventory WHERE quantity <= minimum_quantity").get().count;
  const reservations = db.prepare("SELECT COUNT(*) AS count FROM reservations WHERE status='Nová'").get().count;
  res.json({ employees, openTasks, lowStock, reservations });
});

app.get("/api/management/employees", requireAuth, requireManagement, (req, res) => {
  res.json(db.prepare("SELECT discord_id, username, display_name, role_name, active, created_at FROM employees ORDER BY display_name").all());
});

app.get("/api/management/finance", requireAuth, requireManagement, (req, res) => {
  res.json(db.prepare("SELECT * FROM finance_transactions ORDER BY id DESC LIMIT 100").all());
});

app.get("/api/management/inventory", requireAuth, requireManagement, (req, res) => {
  res.json(db.prepare("SELECT * FROM inventory ORDER BY name").all());
});

app.get("/api/management/audit", requireAuth, requireManagement, (req, res) => {
  res.json(db.prepare("SELECT * FROM audit_log ORDER BY id DESC LIMIT 100").all());
});

app.get("/api/portal/tasks", requireAuth, (req, res) => {
  res.json(db.prepare("SELECT * FROM tasks WHERE assigned_to IS NULL OR assigned_to=? ORDER BY id DESC").all(req.session.user.id));
});

app.post("/api/public/reservations", (req, res) => {
  const { customerName, contact, date, time, partySize, notes } = req.body;
  if (!customerName || !date || !time || !Number.isInteger(Number(partySize)) || Number(partySize) < 1 || Number(partySize) > 30) {
    return res.status(400).json({ error: "Zkontroluj jméno, datum, čas a počet osob." });
  }
  const result = db.prepare(`
    INSERT INTO reservations (customer_name, contact, reservation_date, reservation_time, party_size, notes)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(String(customerName).slice(0, 100), String(contact || "").slice(0, 120), String(date), String(time), Number(partySize), String(notes || "").slice(0, 1000));
  res.status(201).json({ success: true, reservationId: result.lastInsertRowid });
});

app.get("/api/health", (req, res) => res.json({ status: "ok", service: "The Palace" }));

app.listen(PORT, () => console.log(`The Palace is running at http://localhost:${PORT}`));
