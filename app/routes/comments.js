import { Router } from "express";
import pool from "../config/db.js";

const router = Router();

router.get("/api/comments", async (req, res) => {
  let { search } = req.query;

  if (!("search" in req.query)) {
    return res.status(400).json({ error: "Search parameter required" });
  }

  if (search.length === 0) {
    return res.status(400).json({ error: "Search value required: integer" }); 
  }

  const blacklist = /union|select|insert|update|delete|drop|and|or|'|"|;|--|-|\(|\)|=|\|| |\+/gi;
  if (blacklist.test(search)) {
    return res.status(400).json({ error: "Invalid search query" });
  }

  search = decodeURIComponent(search);

  try {
    const result = await pool.query(`SELECT c.id, c.comment, c.created_at, cu.name
                   FROM comments c
                   JOIN customers cu ON c.customer_id = cu.id
                   WHERE c.id = ${search}`);
    res.json({ comment: result.rows[0] || null });
  } catch (err) {
    console.error("Get comment error:", err.message);
    res.status(500).json({ error: "Failed to get comment" });
  }
});

router.post("/product/:id", async (req, res) => {
  const { id } = req.params;
  const { comment } = req.body;

  if (!req.session.customer) {
    return res.redirect("/customer/login");
  }

  if (!comment || !comment.trim()) {
    return res.redirect(`/product/${id}`);
  }

  try {
    const existingComments = await pool.query(
      "SELECT COUNT(*) FROM comments WHERE customer_id = $1 AND product_id = $2",
      [req.session.customer.id, id]
    );
    const isFirstCommentOnProduct = parseInt(existingComments.rows[0].count) === 0;

    await pool.query(
      "INSERT INTO comments (product_id, customer_id, comment) VALUES ($1, $2, $3)",
      [id, req.session.customer.id, comment.trim()]
    );

    if (isFirstCommentOnProduct) {
      await pool.query(
        "UPDATE customers SET membership_points = membership_points + 10 WHERE id = $1",
        [req.session.customer.id]
      );
    }

    res.redirect(`/product/${id}`);
  } catch (err) {
    console.error("Add comment error:", err.message);
    res.redirect(`/product/${id}`);
  }
});

router.delete("/comments/:commentId", async (req, res) => {
  const { commentId } = req.params;

  if (!req.session.customer) {
    return res.status(401).json({ error: "Must be logged in" });
  }

  try {
    const result = await pool.query(
      "DELETE FROM comments WHERE id = $1 AND customer_id = $2 RETURNING *",
      [commentId, req.session.customer.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Comment not found or not yours" });
    }
    res.json({ success: true });
  } catch (err) {
    console.error("Delete comment error:", err.message);
    res.status(500).json({ error: "Failed to delete comment" });
  }
});

export default router;
