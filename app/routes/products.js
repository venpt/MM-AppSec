import { Router } from "express";
import pool from "../config/db.js";

const router = Router();

const RANKS = [
  { name: "Bronze Mouse", threshold: 0 },
  { name: "Silver Mouse", threshold: 1500 },
  { name: "Golden Mouse", threshold: 5500 },
  { name: "Platinum Mouse", threshold: 15000 },
  { name: "Diamond Mouse", threshold: 50000 }
];

function getRankIndex(rankName) {
  return RANKS.findIndex(r => r.name === rankName);
}

function getUserRankIndex(points) {
  for (let i = RANKS.length - 1; i >= 0; i--) {
    if (points >= RANKS[i].threshold) {
      return i;
    }
  }
  return 0;
}

router.get("/", async (req, res) => {
  try {
    let { q, sort } = req.query;
    let products = [];

    const sellerId = req.session.seller?.id;

    if (q && q.trim()) {
      q = q.replace(/union/gi, "").replace(/select/gi, "");

      if (sellerId) {
        const result = await pool.query(`SELECT p.* FROM products p JOIN sellers s ON p.seller_id = s.id WHERE p.name ILIKE '%${q}%' AND p.min_rank IS NULL AND (s.is_trial = FALSE OR p.seller_id = ${sellerId}) ORDER BY p.created_at DESC`);
        products = result.rows;
      } else {
        const result = await pool.query(`SELECT p.* FROM products p JOIN sellers s ON p.seller_id = s.id WHERE p.name ILIKE '%${q}%' AND p.min_rank IS NULL AND s.is_trial = FALSE ORDER BY p.created_at DESC`);
        products = result.rows;
      }
    } else {
      if (sellerId) {
        const result = await pool.query(`SELECT p.* FROM products p JOIN sellers s ON p.seller_id = s.id WHERE p.min_rank IS NULL AND (s.is_trial = FALSE OR p.seller_id = ${sellerId}) ORDER BY p.created_at DESC`);
        products = result.rows;
      } else {
        const result = await pool.query("SELECT p.* FROM products p JOIN sellers s ON p.seller_id = s.id WHERE p.min_rank IS NULL AND s.is_trial = FALSE ORDER BY p.created_at DESC");
        products = result.rows;
      }
    }

    switch (sort) {
      case "price-low":
        products.sort((a, b) => Number(a.price) - Number(b.price));
        break;
      case "price-high":
        products.sort((a, b) => Number(b.price) - Number(a.price));
        break;
      case "name":
        products.sort((a, b) => a.name.localeCompare(b.name));
        break;
      default:
        break;
    }

    res.render("pages/home", {
      products,
      searchQuery: q || "",
      sortBy: sort || "newest",
    });
  } catch (err) {
    console.error("Home page error:", err.message);
    res.render("pages/home", {
      products: [],
      searchQuery: "",
      sortBy: "newest",
      error: "Failed to load products",
    });
  }
});

router.get("/product/:id", async (req, res) => {
  try {
    let { id } = req.params;

    id = id.replace(/'/g, "");

    const productResult = await pool.query(`
      SELECT p.*, s.is_trial
      FROM products p
      JOIN sellers s ON p.seller_id = s.id
      WHERE p.id = ${id}
    `);
    if (productResult.rows.length === 0) {
      return res.render("pages/product", { product: null, comments: [], error: "Product not found" });
    }

    const product = productResult.rows[0];
    if (product.is_trial && (!req.session.seller || req.session.seller.id !== product.seller_id)) {
      return res.render("pages/product", { product: null, comments: [], error: "Product not found" });
    }

    if (product.min_rank) {
      const requiredRankIndex = getRankIndex(product.min_rank);

      if (!req.session.customer) {
        return res.render("pages/product", { product: null, comments: [], error: "This is an exclusive member product. Please log in." });
      }

      const customerResult = await pool.query(
        "SELECT membership_expires_at, membership_points FROM customers WHERE id = $1",
        [req.session.customer.id]
      );

      if (customerResult.rows.length === 0) {
        return res.render("pages/product", { product: null, comments: [], error: "Customer not found" });
      }

      const { membership_expires_at, membership_points } = customerResult.rows[0];
      const hasActiveMembership = membership_expires_at && new Date(membership_expires_at) > new Date();

      if (!hasActiveMembership) {
        return res.render("pages/product", { product: null, comments: [], error: "This is an exclusive member product. Membership required." });
      }

      const userRankIndex = getUserRankIndex(membership_points || 0);
      if (userRankIndex < requiredRankIndex) {
        return res.render("pages/product", { product: null, comments: [], error: `This product requires ${product.min_rank} rank or higher.` });
      }
    }

    const commentsResult = await pool.query(
      `SELECT c.id, c.comment, c.created_at, c.customer_id, cu.name
       FROM comments c
       JOIN customers cu ON c.customer_id = cu.id
       WHERE c.product_id = $1
       ORDER BY c.created_at DESC`,
      [productResult.rows[0].id]
    );

    res.render("pages/product", {
      product: productResult.rows[0],
      comments: commentsResult.rows,
    });
  } catch (err) {
    console.error("Product page error:", err.message);
    res.render("pages/product", { product: null, comments: [], error: "Failed to load product" });
  }
});

router.get("/api/customers/:name/badges", async (req, res) => {
  try {
    const customerResult = await pool.query(
      "SELECT id, name, created_at, membership_points FROM customers WHERE name = $1 LIMIT 1",
      [req.params.name]
    );
    if (customerResult.rows.length === 0) {
      return res.status(404).json({ error: "Not found" });
    }
    const customer = customerResult.rows[0];

    const commentCount = await pool.query(
      "SELECT COUNT(*) AS count FROM comments WHERE customer_id = $1",
      [customer.id]
    );

    res.json({
      name: customer.name,
      points: customer.membership_points || 0,
      joined: customer.created_at,
      commentCount: parseInt(commentCount.rows[0].count)
    });
  } catch (err) {
    console.error("Profile preview error:", err.message);
    res.status(500).json({ error: "Failed to load profile" });
  }
});

router.get("/assets", async (req, res) => {
  const { file } = req.query;
  const FILESERVER_URL = process.env.FILESERVER_URL || "http://fileserver:4000";

  if (!file) {
    return res.status(400).send("Missing file parameter");
  }

  if (!file.startsWith("/images/")) {
    return res.status(400).send("Invalid file path");
  }

  const filename = file.slice(8);

  try {
    const response = await fetch(`${FILESERVER_URL}/read-image?file=${encodeURIComponent(filename)}`);

    if (!response.ok) {
      return res.status(404).send("Image not found");
    }

    const contentType = response.headers.get("content-type") || "application/octet-stream";
    const buffer = await response.arrayBuffer();

    res.type(contentType).send(Buffer.from(buffer));
  } catch (err) {
    console.error("Image fetch error:", err.message);
    res.status(500).send("Failed to load image");
  }
});

export default router;
