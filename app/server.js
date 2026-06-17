import "dotenv/config";
import express from "express";
import session from "express-session";
import cookieParser from "cookie-parser";
import crypto from "crypto";
import bcrypt from "bcrypt";
import path from "path";
import { fileURLToPath } from "url";
import { createServer } from "http";
import { WebSocketServer } from "ws";
import multer from "multer";
import { fileTypeFromBuffer } from "file-type";
import pool, { adminPool } from "./config/db.js";

import authRoutes from "./routes/auth.js";
import accountRoutes from "./routes/account.js";
import registrationRoutes from "./routes/registration.js";
import sellerRoutes from "./routes/seller.js";
import orderRoutes from "./routes/orders.js";
import productRoutes from "./routes/products.js";
import commentRoutes from "./routes/comments.js";
import supportRoutes from "./routes/support.js";
import wishlistRoutes from "./routes/wishlist.js";
import membershipRoutes from "./routes/membership.js";
import adminRoutes from "./routes/admin.js";
import shippingRoutes from "./routes/shipping.js";
import blogRoutes from "./routes/blog.js";
import cartRoutes from "./routes/cart.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));
app.set("etag", false);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, "public")));
app.use(cookieParser());

app.use(
  session({
    secret: process.env.SESSION_SECRET || "raw5829a5uu#22_2551fawGfaw9aur8a9ua92utr8a9ua",
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: false,
      secure: false,
      sameSite: "strict",
      maxAge: 24 * 60 * 60 * 1000,
    },
  })
);

app.use(async (req, res, next) => {
  if (!req.session.customer && req.cookies.stayLoggedIn) {
    try {
      const decoded = Buffer.from(req.cookies.stayLoggedIn, "base64").toString();
      const [username, pinHash] = decoded.split(":");

      const result = await pool.query(
        "SELECT id, username, name, balance, created_at, remember_token FROM customers WHERE username = $1",
        [username]
      );

      if (result.rows.length > 0) {
        const customer = result.rows[0];
        const expectedHash = crypto.createHash("md5").update(customer.remember_token || "").digest("hex");

        if (pinHash === expectedHash) {
          req.session.customer = {
            id: customer.id,
            username: customer.username,
            name: customer.name,
            balance: customer.balance,
            created_at: customer.created_at,
          };
        }
      }
    } catch (e) {}
  }

  if (!req.session.internal && req.cookies.internalStay) {
    try {
      const decoded = Buffer.from(req.cookies.internalStay, "base64").toString();
      const [username, token] = decoded.split(":");

      const result = await pool.query(
        "SELECT id, username, display_name, remember_token FROM moderators WHERE username = $1",
        [username]
      );

      if (result.rows.length > 0) {
        const staff = result.rows[0];
        const tokenHash = crypto.createHash("sha256").update(token || "").digest("hex");

        if (staff.remember_token === tokenHash) {
          req.session.internal = {
            id: staff.id,
            username: staff.username,
            display_name: staff.display_name,
            pending_role: true
          };
        }
      }
    } catch (e) {}
  }

  next();
});

function safeJSON(obj) {
  return JSON.stringify(obj)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e");
}

app.use((req, res, next) => {
  res.locals.customer = req.session.customer || null;
  res.locals.seller = req.session.seller || null;
  res.locals.safeJSON = safeJSON;
  next();
});

app.use("/", authRoutes);
app.use("/", accountRoutes);
app.use("/", registrationRoutes);
app.use("/", sellerRoutes);
app.use("/", orderRoutes);
app.use("/", productRoutes);
app.use("/", commentRoutes);
app.use("/", supportRoutes);
app.use("/", wishlistRoutes);
app.use("/", membershipRoutes);
app.use("/", adminRoutes);
app.use("/", shippingRoutes);
app.use("/", blogRoutes);
app.use("/", cartRoutes);

app.get("/about", (req, res) => {
  res.render("pages/about");
});

app.get("/careers", (req, res) => {
  res.render("pages/careers");
});

app.get("/careers/apply", (req, res) => {
  const job = req.query.job || "Unknown Position";
  const location = req.query.loc || "Unknown Location";
  res.render("pages/careers-apply", { job, location });
});

const resumeUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 }
});

const FILESERVER_URL = process.env.FILESERVER_URL || "http://fileserver:4000";

const APPLICATION_DRAFT_TTL_MS = 30 * 60 * 1000;
const applicationDrafts = new Map();

function createApplicationDraft(data) {
  const token = crypto.randomBytes(32).toString("hex");
  applicationDrafts.set(token, { data, expiresAt: Date.now() + APPLICATION_DRAFT_TTL_MS });
  return token;
}

function consumeApplicationDraft(token) {
  if (typeof token !== "string" || token.length !== 64) return null;
  const entry = applicationDrafts.get(token);
  if (!entry) return null;
  applicationDrafts.delete(token);
  if (entry.expiresAt < Date.now()) return null;
  return entry.data;
}

setInterval(() => {
  const now = Date.now();
  for (const [token, entry] of applicationDrafts) {
    if (entry.expiresAt < now) applicationDrafts.delete(token);
  }
}, 5 * 60 * 1000).unref();

app.post("/careers/apply", (req, res, next) => {
  resumeUpload.single("resume")(req, res, (err) => {
    if (err) {
      const job = req.body?.job || "Unknown Position";
      const location = req.body?.location || "Unknown Location";
      if (err.code === "LIMIT_FILE_SIZE") {
        return res.status(400).render("pages/careers-apply", {
          job, location, error: "Error: Maximum resume size is 2MB."
        });
      }
      return res.status(400).render("pages/careers-apply", {
        job, location, error: "Resume upload failed."
      });
    }
    next();
  });
}, async (req, res) => {
  const job = req.body?.job || "Unknown Position";
  const location = req.body?.location || "Unknown Location";

  if (!req.file) {
    return res.status(400).render("pages/careers-apply", {
      job, location, error: "Resume is required."
    });
  }
  const type = await fileTypeFromBuffer(req.file.buffer);
  if (!type || type.mime !== "application/pdf") {
    return res.status(400).render("pages/careers-apply", {
      job, location, error: "Only PDF files are allowed."
    });
  }

  try {
    const filename = `${crypto.randomBytes(8).toString("hex")}.pdf`;

    const uploadRes = await fetch(`${FILESERVER_URL}/write?type=resume&filename=${filename}`, {
      method: "POST",
      body: req.file.buffer
    });
    const result = await uploadRes.json();

    if (!result.success) {
      throw new Error("Upload failed");
    }

    const previewUrl = `${FILESERVER_URL}/parse-resume` +
                       (job ? `?position=${encodeURIComponent(job)}` : "");
    const previewRes = await fetch(previewUrl, {
      method: "POST",
      headers: { "content-type": "application/pdf" },
      body: req.file.buffer
    });
    const preview = await previewRes.text();
    const parseFailed = !previewRes.ok;

    const name = req.body.name || "";
    const email = req.body.email || "";
    const cover = req.body.cover || "";
    const token = createApplicationDraft({ job, location, filename, name, email, cover });

    res.render("pages/careers-preview", {
      job, location, filename, preview, parseFailed, name, email, cover, token
    });
  } catch (err) {
    console.error("Resume upload error:", err.message);
    res.status(500).render("pages/careers-apply", {
      job, location, error: "Failed to submit application. Please try again."
    });
  }
});

app.post("/careers/apply/confirm", (req, res) => {
  const draft = consumeApplicationDraft(req.body?.token);
  if (!draft) {
    return res.status(400).render("pages/careers-apply", {
      job: "Unknown Position",
      location: "Unknown Location",
      error: "Your application session expired or is invalid. Please re-upload your resume."
    });
  }
  res.redirect('/careers/thanks?name=' + encodeURIComponent(draft.name || ''));
});

app.get("/careers/thanks", (req, res) => {
  res.render("pages/careers-thanks");
});

const server = createServer(app);
const wss = new WebSocketServer({ server, path: "/chat" });

const trialRateLimits = new Map();

wss.on("connection", (ws, req) => {
  const clientIP = req.socket.remoteAddress;
  console.log("Chat client connected");

  ws.on("message", async (data) => {
    try {
      const message = JSON.parse(data);

      if (message.type === "chat") {
        const userMessage = message.content;

        const query = `SELECT id FROM support_tickets WHERE name = '${userMessage}'`;
        await pool.query(query);

        if (userMessage.toLowerCase().includes("trial")) {
          const now = Date.now();
          const windowMs = 15 * 60 * 1000;
          const maxTrials = 3;

          let rateData = trialRateLimits.get(clientIP);
          if (!rateData || now > rateData.resetTime) {
            rateData = { count: 0, resetTime: now + windowMs };
            trialRateLimits.set(clientIP, rateData);
          }

          if (rateData.count >= maxTrials) {
            const minutes = Math.ceil((rateData.resetTime - now) / 60000);
            ws.send(JSON.stringify({
              type: "bot",
              content: `Too many trial accounts requested. Try again in ${minutes} minute(s).`
            }));
            return;
          }

          rateData.count++;

          const xxx = String(Math.floor(Math.random() * 900) + 100);
          const xx = String(Math.floor(Math.random() * 90) + 10);
          const merchantKey = `ZQ525-${xxx}-${xx}`;

          const pick = s => s[Math.floor(Math.random() * s.length)];
          const all = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%&*";
          let pw = pick("ABCDEFGHIJKLMNOPQRSTUVWXYZ") + pick("abcdefghijklmnopqrstuvwxyz") + pick("0123456789") + pick("!@#$%&*");
          for (let i = 0; i < 12; i++) pw += pick(all);
          const password = pw.split("").sort(() => Math.random() - 0.5).join("");

          const hashedPassword = await bcrypt.hash(password, 10);

          try {
            await adminPool.query(
              "INSERT INTO sellers (merchant_key, password, is_trial) VALUES ($1, $2, TRUE)",
              [merchantKey, hashedPassword]
            );

            ws.send(JSON.stringify({
              type: "bot",
              content: `Trial account created!\n\nMerchant Key: ${merchantKey}\nPassword: ${password}\n\nNote: Trial products are only visible to you, not to customers.`
            }));
          } catch (dbErr) {
            ws.send(JSON.stringify({
              type: "bot",
              content: "Could not create trial account. Please try again."
            }));
          }
          return;
        }

        ws.send(JSON.stringify({
          type: "bot",
          content: "Thanks for your message! Support will get back to you shortly."
        }));
      }
    } catch (err) {
      console.error("WebSocket error:", err.message);
      ws.send(JSON.stringify({
        type: "bot",
        content: "Thanks for your message! Support will get back to you shortly."
      }));
    }
  });

  ws.on("close", () => {
    console.log("Chat client disconnected");
  });
});

server.listen(PORT, () => console.log(`Server running at http://localhost:80`));
