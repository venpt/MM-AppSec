import { Router } from "express";
import pool from "../config/db.js";

const router = Router();

router.get("/wishlist", (req, res) => {
  if (!req.session.customer) {
    return res.redirect("/customer/login");
  }
  res.redirect("/customer/profile#wishlist");
});

router.get("/api/wishlist", async (req, res) => {
  if (!req.session.customer) {
    return res.status(401).json({ error: "Not authenticated" });
  }

  try {
    const result = await pool.query(
      `SELECT w.id, w.product_id, w.created_at, p.name, p.price, p.image
       FROM wishlists w
       JOIN products p ON w.product_id = p.id
       WHERE w.customer_id = $1
       ORDER BY w.created_at DESC`,
      [req.session.customer.id]
    );

    res.json({ items: result.rows });
  } catch (err) {
    console.error("Get wishlist error:", err.message);
    res.status(500).json({ error: "Failed to fetch wishlist" });
  }
});

router.post("/api/wishlist", async (req, res) => {
  if (!req.session.customer) {
    return res.status(401).json({ error: "Not authenticated" });
  }

  const { productId } = req.body;

  if (!productId) {
    return res.status(400).json({ error: "Product ID is required" });
  }

  try {
    const productCheck = await pool.query(
      "SELECT id FROM products WHERE id = $1",
      [productId]
    );

    if (productCheck.rows.length === 0) {
      return res.status(404).json({ error: "Product not found" });
    }

    await pool.query(
      "INSERT INTO wishlists (customer_id, product_id) VALUES ($1, $2) ON CONFLICT (customer_id, product_id) DO NOTHING",
      [req.session.customer.id, productId]
    );

    res.json({ success: true, message: "Added to wishlist" });
  } catch (err) {
    console.error("Add to wishlist error:", err.message);
    res.status(500).json({ error: "Failed to add to wishlist" });
  }
});

router.delete("/api/wishlist/:productId", async (req, res) => {
  if (!req.session.customer) {
    return res.status(401).json({ error: "Not authenticated" });
  }

  const { productId } = req.params;

  try {
    const result = await pool.query(
      "DELETE FROM wishlists WHERE customer_id = $1 AND product_id = $2 RETURNING id",
      [req.session.customer.id, productId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Item not in wishlist" });
    }

    res.json({ success: true, message: "Removed from wishlist" });
  } catch (err) {
    console.error("Remove from wishlist error:", err.message);
    res.status(500).json({ error: "Failed to remove from wishlist" });
  }
});

router.get("/api/wishlist/check/:productId", async (req, res) => {
  if (!req.session.customer) {
    return res.json({ inWishlist: false });
  }

  const { productId } = req.params;

  try {
    const result = await pool.query(
      "SELECT id FROM wishlists WHERE customer_id = $1 AND product_id = $2",
      [req.session.customer.id, productId]
    );

    res.json({ inWishlist: result.rows.length > 0 });
  } catch (err) {
    console.error("Check wishlist error:", err.message);
    res.json({ inWishlist: false });
  }
});

export default router;
