import { Router } from "express";
import pool from "../config/db.js";
import rateLimit from "express-rate-limit";

const router = Router();

function generateCaptcha(req) {
  const num1 = Math.floor(Math.random() * 10) + 1;
  const num2 = Math.floor(Math.random() * 10) + 1;
  req.session.captcha = num1 + num2;
  return `${num1} + ${num2}`;
}

const regLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 3,
  handler: (req, res) => {
    const minutes = Math.ceil((req.rateLimit.resetTime - Date.now()) / 60000);
    res.render("pages/customer-register", {
      error: `Too many requests. Try again in ${minutes} minute(s).`,
      success: false,
      username: "",
      captchaQuestion: generateCaptcha(req)
    });
  }
});

router.get("/customer/register", (req, res) => {
  res.render("pages/customer-register", {
    error: null,
    success: false,
    username: "",
    captchaQuestion: generateCaptcha(req)
  });
});

router.post("/customer/register", regLimiter, async (req, res) => {
  const { name, username, password, captcha } = req.body;

  if (!name || !username || !password) {
    return res.render("pages/customer-register", {
      error: "All fields are required",
      success: false,
      username: "",
      captchaQuestion: req.session.captchaQuestion || "? + ?"
    });
  }

  if (!captcha || parseInt(captcha) !== req.session.captcha) {
    return res.render("pages/customer-register", {
      error: "Incorrect CAPTCHA answer.",
      success: false,
      username: username,
      captchaQuestion: generateCaptcha(req)
    });
  }

  const usernameRegex = /^[a-zA-Z0-9_-]{3,20}$/;
  if (!usernameRegex.test(username)) {
    return res.render("pages/customer-register", {
      error: "Username must be 3-20 characters and contain only letters, numbers, underscores, or hyphens.",
      success: false,
      username: "",
      captchaQuestion: generateCaptcha(req)
    });
  }

  const lowerUsername = username.toLowerCase();

  try {
    const existingUser = await pool.query("SELECT id FROM customers WHERE username = $1", [lowerUsername]);

    if (existingUser.rows.length === 0) {
      await pool.query(
        "INSERT INTO customers (username, password, name) VALUES ($1, $2, $3)",
        [lowerUsername, password, name]
      );
    }

    delete req.session.captcha;

    res.render("pages/customer-register", {
      error: null,
      success: true,
      username: username
    });
  } catch (err) {
    console.error("Registration error:", err.message);

    res.render("pages/customer-register", {
      error: "Registration failed. Please try again.",
      success: false,
      username: "",
      captchaQuestion: generateCaptcha(req)
    });
  }
});

export default router;
