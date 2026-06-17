import express from "express";
import pool from "../config/db.js";

const router = express.Router();

router.get("/support", (req, res) => {
  const flash = req.session.flash || {};
  delete req.session.flash;

  res.render("pages/support", {
    error: flash.error || null,
    success: flash.success || null
  });
});

router.post("/support", async (req, res) => {
  const { name, email, message } = req.body;

  if (!name || !email || !message) {
    req.session.flash = { error: "All fields are required" };
    return res.redirect("/support");
  }

  try {
    await pool.query(
      "INSERT INTO support_tickets (name, email, message) VALUES ($1, $2, $3)",
      [name, email, message]
    );

    req.session.flash = { success: "Message sent! We'll get back to you within 24 hours." };
    res.redirect("/support");
  } catch (err) {
    console.error("Support ticket error:", err.message);
    req.session.flash = { error: "Failed to send message. Please try again." };
    res.redirect("/support");
  }
});

export default router;
