import { Router } from "express";
import bcrypt from "bcrypt";
import crypto from "crypto";
import pool from "../config/db.js";

const router = Router();

const sellerLockouts = new Map();

router.get("/customer/login", (req, res) => {
  res.render("pages/customer-login", { error: null });
});

router.post("/customer/login", async (req, res) => {
  const { username, password, rememberMe } = req.body;

  if (!username || !password) {
    return res.render("pages/customer-login", { error: "Username and password are required" });
  }

  const lowerUsername = username.toLowerCase();

  try {
    const result = await pool.query(
      `SELECT id, username, name, balance, created_at FROM customers WHERE username = '${lowerUsername}' AND password = '${password}'`
    );

    if (result.rows.length === 0) {
      return res.render("pages/customer-login", { error: "Invalid username or password" });
    }

    req.session.regenerate(async (err) => {
      if (err) {
        console.error("Session regeneration failed:", err);
        return res.render("pages/customer-login", { error: "Login failed" });
      }

      const customer = result.rows[0];
      req.session.customer = {
        id: customer.id,
        username: customer.username,
        name: customer.name,
        balance: customer.balance,
        created_at: customer.created_at,
      };

      if (rememberMe) {
        const pin = String(Math.floor(Math.random() * 100000)).padStart(5, "0");
        const pinHash = crypto.createHash("md5").update(pin).digest("hex");
        await pool.query("UPDATE customers SET remember_token = $1 WHERE id = $2", [pin, customer.id]);

        const token = Buffer.from(`${customer.username}:${pinHash}`).toString("base64");
        res.cookie("stayLoggedIn", token, {
          maxAge: 30 * 24 * 60 * 60 * 1000,
          httpOnly: true,
          sameSite: "strict"
        });
      }

      res.redirect("/");
    });
  } catch (err) {
    console.error("Login error:", err.message);
    res.render("pages/customer-login", { error: "Login failed" });
  }
});

router.get("/seller/login", (req, res) => {
  res.render("pages/seller-login", { error: null });
});

router.post("/seller/login", async (req, res) => {
  const { merchant_key, password } = req.body;

  if (!merchant_key || !password) {
    return res.render("pages/seller-login", { error: "Merchant key and password required" });
  }

  try {
    const result = await pool.query(
      "SELECT id, merchant_key, password, is_trial, created_at FROM sellers WHERE merchant_key = $1",
      [merchant_key]
    );

    if (result.rows.length === 0) {
      return res.render("pages/seller-login", { error: "Invalid merchant key or password" });
    }

    const seller = result.rows[0];

    const lockout = sellerLockouts.get(seller.id);
    if (lockout && lockout > Date.now()) {
      const mins = Math.ceil((lockout - Date.now()) / 60000);
      return res.render("pages/seller-login", { error: `Account locked. Try again in ${mins} minute(s).` });
    }

    let isValid = await bcrypt.compare(password, seller.password);
    if (!isValid) {
      isValid = await bcrypt.compare(password.trim(), seller.password);
    }

    if (!isValid) {
      return res.render("pages/seller-login", { error: "Invalid merchant key or password" });
    }

    req.session.regenerate(err => {
      if (err) {
        console.error("Session regeneration failed:", err);
        return res.render("pages/seller-login", { error: "Login failed" });
      }

      req.session.seller = {
        id: seller.id,
        merchant_key: seller.merchant_key,
        is_trial: seller.is_trial,
        created_at: seller.created_at,
      };

      if (seller.is_trial) {
        res.redirect("/seller/dashboard");
      } else {
        req.session.requires2FA = true;
        req.session.twoFACode = String(Math.floor(100000 + Math.random() * 900000));
        res.redirect("/seller/2fa");
      }
    });
  } catch (err) {
    console.error("Seller login error:", err.message);
    res.render("pages/seller-login", { error: "Login failed" });
  }
});

router.get("/seller/2fa", (req, res) => {
  if (!req.session.seller) {
    return res.redirect("/seller/login");
  }
  res.render("pages/seller-2fa", { error: null });
});

router.post("/seller/2fa", (req, res) => {
  if (!req.session.seller || !req.session.twoFACode) {
    return res.redirect("/seller/login");
  }

  const { code } = req.body;

  if (code !== req.session.twoFACode) {
    req.session.twoFAAttempts = (req.session.twoFAAttempts || 0) + 1;

    if (req.session.twoFAAttempts >= 3) {
      const sellerId = req.session.seller.id;
      sellerLockouts.set(sellerId, Date.now() + 10 * 60 * 1000);
      return req.session.destroy(() => res.redirect("/seller/login"));
    }

    return res.render("pages/seller-2fa", { error: "Invalid 2FA code" });
  }

  delete req.session.requires2FA;
  delete req.session.twoFACode;
  res.redirect("/seller/dashboard");
});

router.get("/forgot-password", (req, res) => {
  res.render("pages/forgot-password", { message: null });
});

router.post("/forgot-password", async (req, res) => {
  const { username } = req.body;

  if (!username) {
    return res.render("pages/forgot-password", { message: "Please enter a username." });
  }

  try {
    const result = await pool.query(
      "SELECT id FROM customers WHERE username = $1",
      [username.toLowerCase()]
    );

    if (result.rows.length > 0) {
      return res.render("pages/forgot-password", { message: "If this user exists, a reset link has been sent. " });
    }

    res.render("pages/forgot-password", { message: "If this user exists, a reset link has been sent." });
  } catch (err) {
    console.error("Forgot password error:", err.message);
    res.render("pages/forgot-password", { message: "If this user exists, a reset link has been sent." });
  }
});

router.get("/logout", async (req, res) => {
  if (req.session.customer?.id) {
    try {
      await pool.query("UPDATE customers SET remember_token = NULL WHERE id = $1", [req.session.customer.id]);
    } catch (e) {}
  }

  req.session.destroy((err) => {
    if (err) {
      console.error("Logout error:", err.message);
    }
    res.clearCookie("connect.sid");
    res.clearCookie("stayLoggedIn");
    res.redirect("/");
  });
});

export default router;
