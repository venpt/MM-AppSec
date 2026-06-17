import { Router } from "express";
import pool from "../config/db.js";

const router = Router();

router.get("/api/orders", async (req, res) => {
  if (!req.session.customer) {
    return res.status(401).json({ error: "Not authenticated" });
  }

  try {
    const result = await pool.query(
      "SELECT id, product_id, product_name, price, quantity, created_at FROM orders WHERE customer_id = $1 ORDER BY created_at DESC",
      [req.session.customer.id]
    );
    res.json({ orders: result.rows });
  } catch (err) {
    console.error("Get orders error:", err.message);
    res.status(500).json({ error: "Failed to fetch order history" });
  }
});

router.delete("/api/orders", async (req, res) => {
  if (!req.session.customer) {
    return res.status(401).json({ error: "Not authenticated" });
  }

  try {
    const customerId = req.session.customer.id;

    const deleted = await pool.query(
      "DELETE FROM orders WHERE customer_id = $1 RETURNING product_name",
      [customerId]
    );

    const deletedItems = deleted.rows.map(r => r.product_name);
    res.json({ success: true, message: "Order history cleared", deletedItems });
  } catch (error) {
    console.error("Clear history error:", error);
    res.status(500).json({ error: "Failed to clear history" });
  }
});

export default router;
