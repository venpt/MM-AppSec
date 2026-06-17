import { Router } from "express";
import bcrypt from "bcrypt";
import crypto from "crypto";
import pool, { adminPool } from "../config/db.js";

const router = Router();

const DUMMY_HASH = bcrypt.hashSync("timing_safe_dummy_password", 12);

function generateSlug(title) {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function requireInternal(req, res, next) {
  if (!req.session.internal) {
    return res.redirect("/internal/login");
  }
  if (!req.session.csrfToken) {
    req.session.csrfToken = crypto.randomBytes(16).toString("hex");
  }
  next();
}

function requireCsrf(req, res, next) {
  const sent = req.body?.csrf;
  const sess = req.session.csrfToken;
  if (
    !sess ||
    !sent ||
    typeof sent !== "string" ||
    sent.length !== sess.length ||
    !crypto.timingSafeEqual(Buffer.from(sent), Buffer.from(sess))
  ) {
    return res.status(403).json({ error: "Invalid security token" });
  }
  next();
}

function requireInternalRole(req, res, next) {
  if (!req.session.internal) {
    if (req.path.startsWith("/api/")) {
      return res.status(401).json({ error: "Not authenticated" });
    }
    return res.redirect("/internal/login");
  }
  if (req.session.internal.role === "Moderator") {
    if (req.path.startsWith("/api/")) {
      return res.status(403).json({ error: "Access denied. Support role required." });
    }
    if (!req.session.csrfToken) {
      req.session.csrfToken = crypto.randomBytes(16).toString("hex");
    }
    return res.status(403).render("pages/internal-dashboard", {
      activeTab: "tickets",
      articles: [],
      tickets: [],
      customers: [],
      internal: req.session.internal,
      csrfToken: req.session.csrfToken,
      error: "Access denied. Support role required.",
      success: null,
      actionToast: null
    });
  }
  if (!req.session.csrfToken) {
    req.session.csrfToken = crypto.randomBytes(16).toString("hex");
  }
  next();
}

router.get("/blog", async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT a.id, a.title, a.slug, a.summary, a.created_at, m.display_name as author
       FROM articles a
       LEFT JOIN moderators m ON a.moderator_id = m.id
       WHERE a.published = TRUE
       ORDER BY a.created_at DESC`
    );

    res.render("pages/blog", { articles: result.rows });
  } catch (err) {
    console.error("Blog listing error:", err.message);
    res.render("pages/blog", { articles: [], error: "Failed to load articles" });
  }
});

router.get("/blog/:slug", async (req, res) => {
  const { slug } = req.params;

  try {
    const result = await pool.query(
      `SELECT a.*, m.display_name as author
       FROM articles a
       LEFT JOIN moderators m ON a.moderator_id = m.id
       WHERE a.slug = $1 AND a.published = TRUE`,
      [slug]
    );

    if (result.rows.length === 0) {
      return res.render("pages/blog-article", { article: null, error: "Article not found" });
    }

    res.render("pages/blog-article", { article: result.rows[0] });
  } catch (err) {
    console.error("Article view error:", err.message);
    res.render("pages/blog-article", { article: null, error: "Failed to load article" });
  }
});

router.get("/internal/login", (req, res) => {
  if (req.session.internal) {
    return res.redirect("/internal/dashboard");
  }
  res.render("pages/internal-login", { error: null });
});

router.post("/internal/login", async (req, res) => {
  const { username, password, rememberMe } = req.body;

  if (!username || !password) {
    return res.render("pages/internal-login", { error: "Username and password required" });
  }

  try {
    const result = await pool.query(
      "SELECT id, username, password, display_name FROM moderators WHERE username = $1",
      [username.toLowerCase()]
    );

    const staff = result.rows[0];
    const hashToCompare = staff ? staff.password : DUMMY_HASH;

    const isValid = await bcrypt.compare(password, hashToCompare);

    if (!staff || !isValid) {
      return res.render("pages/internal-login", { error: "Invalid credentials" });
    }

    req.session.regenerate(async (err) => {
      if (err) {
        console.error("Session regeneration failed:", err);
        return res.render("pages/internal-login", { error: "Login failed" });
      }

      req.session.internal = {
        id: staff.id,
        username: staff.username,
        display_name: staff.display_name,
        pending_role: true
      };

      if (rememberMe) {
        const token = crypto.randomBytes(16).toString("hex");
        const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
        await adminPool.query("UPDATE moderators SET remember_token = $1 WHERE id = $2", [tokenHash, staff.id]);

        const cookieValue = Buffer.from(`${staff.username}:${token}`).toString("base64");
        res.cookie("internalStay", cookieValue, {
          maxAge: 30 * 24 * 60 * 60 * 1000,
          httpOnly: true,
          sameSite: "lax",
          secure: false
        });
      }

      res.redirect("/internal/role-select");
    });
  } catch (err) {
    console.error("Support login error:", err.message);
    res.render("pages/internal-login", { error: "Login failed" });
  }
});

router.get("/internal/role-select", (req, res) => {
  if (!req.session.internal) {
    return res.redirect("/internal/login");
  }

  if (req.session.internal.role && !req.session.internal.pending_role) {
    return res.redirect("/internal/dashboard");
  }

  res.render("pages/internal-role-select", {
    internal: req.session.internal,
    error: null
  });
});

router.post("/internal/role-select", (req, res) => {
  if (!req.session.internal) {
    return res.redirect("/internal/login");
  }

  const { role } = req.body;

  if (role === "Moderator") {
    req.session.internal.role = "Moderator";
    req.session.internal.pending_role = false;
    return res.redirect("/internal/dashboard");
  }

  if (role === "Support") {
    return res.render("pages/internal-role-select", {
      internal: req.session.internal,
      error: "Support role requires administrator approval."
    });
  }

  return res.render("pages/internal-role-select", {
    internal: req.session.internal,
    error: "Invalid role selection."
  });
});

router.get("/internal/logout", async (req, res) => {
  if (req.session.internal?.id) {
    try {
      await adminPool.query("UPDATE moderators SET remember_token = NULL WHERE id = $1", [req.session.internal.id]);
    } catch (e) {}
  }

  req.session.destroy((err) => {
    if (err) {
      console.error("Internal logout error:", err.message);
    }
    res.clearCookie("connect.sid");
    res.clearCookie("internalStay");
    res.redirect("/blog");
  });
});

router.get("/internal/dashboard", requireInternal, async (req, res) => {
  if (!req.session.internal.role || req.session.internal.pending_role) {
    req.session.internal.role = "Pending";
    req.session.internal.pending_role = false;
  }

  const activeTab = req.query.tab || "articles";

  if (!req.session.csrfToken) {
    req.session.csrfToken = crypto.randomBytes(16).toString("hex");
  }

  try {
    const articlesResult = await pool.query(
      `SELECT a.*, m.display_name as author
       FROM articles a
       LEFT JOIN moderators m ON a.moderator_id = m.id
       ORDER BY a.created_at DESC, a.id DESC`
    );

    let tickets = [];
    let customers = [];

    if (req.session.internal.role !== "Moderator") {
      const ticketsResult = await pool.query(
        `SELECT * FROM support_tickets ORDER BY created_at DESC`
      );
      tickets = ticketsResult.rows;

      const customersResult = await pool.query(
        `SELECT id, username, name, balance, membership_points, shipping_name, shipping_address, shipping_city, shipping_state, shipping_postal, shipping_country, created_at
         FROM customers ORDER BY id`
      );
      customers = customersResult.rows;
    }

    const actionToast = req.session.actionToast || null;
    req.session.actionToast = null;

    res.render("pages/internal-dashboard", {
      activeTab,
      articles: articlesResult.rows,
      tickets,
      customers,
      internal: req.session.internal,
      csrfToken: req.session.csrfToken,
      success: req.query.success || null,
      error: req.query.error || null,
      actionToast
    });
  } catch (err) {
    console.error("Dashboard error:", err.message);
    res.render("pages/internal-dashboard", {
      activeTab: "articles",
      articles: [],
      tickets: [],
      customers: [],
      internal: req.session.internal,
      csrfToken: req.session.csrfToken,
      error: "Failed to load dashboard",
      success: null,
      actionToast: null
    });
  }
});

router.get("/internal/article/new", requireInternal, (req, res) => {
  res.render("pages/internal-editor", {
    article: null,
    internal: req.session.internal,
    csrfToken: req.session.csrfToken,
    error: null
  });
});

router.post("/internal/article", requireInternal, requireCsrf, async (req, res) => {
  const { title, content, summary, published } = req.body;

  if (!title || !content) {
    return res.render("pages/internal-editor", {
      article: { title, content, summary, published: published === "on" },
      internal: req.session.internal,
      csrfToken: req.session.csrfToken,
      error: "Title and content are required"
    });
  }

  const slug = generateSlug(title);

  try {
    await pool.query(
      `INSERT INTO articles (moderator_id, title, slug, content, summary, published)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [req.session.internal.id, title, slug, content, summary || null, published === "on"]
    );

    res.redirect("/internal/dashboard?tab=articles&success=Article created successfully");
  } catch (err) {
    console.error("Create article error:", err.message);
    res.render("pages/internal-editor", {
      article: { title, content, summary, published: published === "on" },
      internal: req.session.internal,
      csrfToken: req.session.csrfToken,
      error: err.code === "23505" ? "An article with this title already exists" : "Failed to create article"
    });
  }
});

router.get("/internal/article/:id/edit", requireInternal, async (req, res) => {
  const { id } = req.params;

  try {
    const result = await pool.query("SELECT * FROM articles WHERE id = $1", [id]);

    if (result.rows.length === 0) {
      return res.redirect("/internal/dashboard?tab=articles&error=Article not found");
    }

    res.render("pages/internal-editor", {
      article: result.rows[0],
      internal: req.session.internal,
      csrfToken: req.session.csrfToken,
      error: null
    });
  } catch (err) {
    console.error("Edit form error:", err.message);
    res.redirect("/internal/dashboard?tab=articles&error=Failed to load article");
  }
});

router.post("/internal/article/:id", requireInternal, requireCsrf, async (req, res) => {
  const { id } = req.params;
  const { title, content, summary, published } = req.body;

  if (!title || !content) {
    return res.render("pages/internal-editor", {
      article: { id, title, content, summary, published: published === "on" },
      internal: req.session.internal,
      csrfToken: req.session.csrfToken,
      error: "Title and content are required"
    });
  }

  const slug = generateSlug(title);

  try {
    const result = await pool.query(
      `UPDATE articles
       SET title = $1, slug = $2, content = $3, summary = $4, published = $5, updated_at = NOW()
       WHERE id = $6
       RETURNING *`,
      [title, slug, content, summary || null, published === "on", id]
    );

    if (result.rowCount === 0) {
      return res.redirect("/internal/dashboard?tab=articles&error=Article not found");
    }

    res.redirect("/internal/dashboard?tab=articles&success=Article updated successfully");
  } catch (err) {
    console.error("Update article error:", err.message);
    res.render("pages/internal-editor", {
      article: { id, title, content, summary, published: published === "on" },
      internal: req.session.internal,
      csrfToken: req.session.csrfToken,
      error: err.code === "23505" ? "An article with this title already exists" : "Failed to update article"
    });
  }
});

router.delete("/api/articles/:id", requireInternal, requireCsrf, async (req, res) => {
  const { id } = req.params;

  try {
    const result = await pool.query(
      "DELETE FROM articles WHERE id = $1 RETURNING title",
      [id]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ error: "Article not found" });
    }

    res.json({ success: true, message: `Deleted: ${result.rows[0].title}` });
  } catch (err) {
    console.error("Delete article error:", err.message);
    res.status(500).json({ error: "Failed to delete article" });
  }
});

router.post("/api/articles/:id/toggle-publish", requireInternal, requireCsrf, async (req, res) => {
  const { id } = req.params;

  try {
    const result = await pool.query(
      "UPDATE articles SET published = NOT published, updated_at = NOW() WHERE id = $1 RETURNING published",
      [id]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ error: "Article not found" });
    }

    res.json({ success: true, published: result.rows[0].published });
  } catch (err) {
    console.error("Toggle publish error:", err.message);
    res.status(500).json({ error: "Failed to toggle publish status" });
  }
});

router.post("/api/tickets/:id/status", requireInternalRole, requireCsrf, async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;

  const validStatuses = ["open", "in_progress", "resolved"];
  if (!validStatuses.includes(status)) {
    return res.status(400).json({ error: "Invalid status" });
  }

  try {
    const result = await pool.query(
      "UPDATE support_tickets SET status = $1 WHERE id = $2 RETURNING *",
      [status, id]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ error: "Ticket not found" });
    }

    res.json({ success: true, ticket: result.rows[0] });
  } catch (err) {
    console.error("Update ticket error:", err.message);
    res.status(500).json({ error: "Failed to update ticket" });
  }
});

router.delete("/api/tickets/:id", requireInternalRole, requireCsrf, async (req, res) => {
  const { id } = req.params;

  try {
    const result = await pool.query(
      "DELETE FROM support_tickets WHERE id = $1 RETURNING name",
      [id]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ error: "Ticket not found" });
    }

    res.json({ success: true, message: `Deleted ticket from: ${result.rows[0].name}` });
  } catch (err) {
    console.error("Delete ticket error:", err.message);
    res.status(500).json({ error: "Failed to delete ticket" });
  }
});

router.all("/internal/customer/add-credit", requireInternalRole, async (req, res) => {
  const username = req.body?.username || req.query?.username;
  const amount = parseFloat(req.body?.amount || req.query?.amount);
  const reason = req.body?.reason || req.query?.reason || "None";
  const csrfToken = req.body?.csrf ?? req.query?.csrf;

  if (csrfToken !== undefined) {
    if (csrfToken !== req.session.csrfToken) {
      if (req.method === "GET") {
        return res.redirect("/internal/dashboard?tab=customers&error=Invalid security token");
      }
      return res.status(403).json({ error: "Invalid security token" });
    }
  }

  if (!username) {
    if (req.method === "GET" && !req.query.username) {
      return res.redirect("/internal/dashboard?tab=customers");
    }
    return res.status(400).json({ error: "Username is required" });
  }

  if (isNaN(amount) || amount <= 0) {
    if (req.method === "GET" && !req.query.amount) {
      return res.redirect("/internal/dashboard?tab=customers");
    }
    return res.status(400).json({ error: "Invalid amount" });
  }

  if (amount > 10000) {
    return res.status(400).json({ error: "Amount exceeds maximum limit of $10,000" });
  }

  try {
    const customer = await pool.query("SELECT id, balance, username FROM customers WHERE username = $1", [username]);

    if (customer.rows.length === 0) {
      if (req.method === "GET") {
        return res.redirect("/internal/dashboard?tab=customers&error=Customer not found");
      }
      return res.status(404).json({ error: "Customer not found" });
    }

    const customerId = customer.rows[0].id;

    const result = await adminPool.query(
      "UPDATE customers SET balance = balance + $1 WHERE id = $2 RETURNING balance",
      [amount, customerId]
    );

    const newBalance = parseFloat(result.rows[0].balance);

    if (req.method === "GET") {
      req.session.actionToast = "success";
      return res.redirect("/internal/dashboard?tab=customers");
    }

    res.json({
      success: true,
      customerId: customerId,
      username: username,
      amountAdded: amount,
      newBalance: newBalance,
      reason: reason
    });
  } catch (err) {
    console.error("Add credit error:", err.message);
    if (req.method === "GET") {
      return res.redirect("/internal/dashboard?tab=customers&error=Failed to add credit");
    }
    res.status(500).json({ error: "Failed to add credit" });
  }
});

export default router;
