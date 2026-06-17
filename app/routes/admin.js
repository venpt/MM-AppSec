import { Router } from "express";
import crypto from "crypto";
import { adminPool } from "../config/db.js";

const router = Router();

const ENCRYPTION_KEY = Buffer.from(process.env.ADMIN_ENCRYPTION_KEY || "s3cr3tK3y!@#1234");

function decrypt(ciphertext) {
  const data = Buffer.from(ciphertext, "base64");
  const iv = data.subarray(0, 16);
  const encrypted = data.subarray(16);
  const decipher = crypto.createDecipheriv("aes-128-cbc", ENCRYPTION_KEY, iv);
  const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
  return decrypted.toString("utf8");
}

router.get("/admin/login", (req, res) => {
  res.render("pages/admin-login");
});

router.get("/admin/dashboard", (req, res) => {
  const token = req.cookies.adminToken;

  if (!token) {
    return res.status(401).send("Unauthorized - No adminToken provided");
  }

  try {
    const decrypted = decrypt(token);

    if (!decrypted.toLowerCase().includes("admin")) {
      return res.status(403).send("Access Denied - Not an admin");
    }

    res.render("pages/admin-dashboard", {
      admin: { id: 1, username: "admin", role: "admin" }
    });
  } catch (err) {
    if (err.message.includes("bad decrypt") || err.message.includes("wrong final block")) {
      return res.status(500).send("Invalid Padding");
    }
    return res.status(500).send("Decryption Error: " + err.message);
  }
});

function requireAdmin(req, res, next) {
  const token = req.cookies.adminToken;
  if (!token) {
    return res.status(401).send("Unauthorized - No adminToken provided");
  }
  try {
    const decrypted = decrypt(token);
    if (!decrypted.toLowerCase().includes("admin")) {
      return res.status(403).send("Access Denied - Not an admin");
    }
    next();
  } catch (err) {
    if (err.message.includes("bad decrypt") || err.message.includes("wrong final block")) {
      return res.status(500).send("Invalid Padding");
    }
    return res.status(500).send("Decryption Error: " + err.message);
  }
}

router.get("/admin/sellers", requireAdmin, async (req, res) => {
  try {
    const result = await adminPool.query(
      "SELECT id, merchant_key, is_trial, created_at FROM sellers ORDER BY id ASC"
    );
    res.json({ sellers: result.rows });
  } catch (err) {
    res.status(500).json({ error: "Database error" });
  }
});

router.post("/admin/sellers/:id/upgrade", requireAdmin, async (req, res) => {
  const { id } = req.params;
  try {
    const result = await adminPool.query(
      "UPDATE sellers SET is_trial = FALSE WHERE id = $1 AND is_trial = TRUE RETURNING id, merchant_key",
      [id]
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ error: "Trial seller not found" });
    }
    res.json({ success: true, seller: result.rows[0] });
  } catch (err) {
    res.status(500).json({ error: "Database error" });
  }
});

router.post("/admin/sellers/:id/delete", requireAdmin, async (req, res) => {
  const { id } = req.params;
  try {
    const result = await adminPool.query(
      "DELETE FROM sellers WHERE id = $1 RETURNING id, merchant_key",
      [id]
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ error: "Seller not found" });
    }
    res.json({ success: true, seller: result.rows[0] });
  } catch (err) {
    res.status(500).json({ error: "Database error" });
  }
});

export default router;
