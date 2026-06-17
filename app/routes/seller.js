import { Router } from "express";
import pool, { adminPool } from "../config/db.js";
import multer from "multer";
import crypto from "crypto";
import sharp from "sharp";
import { fileTypeFromBuffer } from "file-type";

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });
const FILESERVER_URL = process.env.FILESERVER_URL || "http://fileserver:4000";

router.get("/seller/dashboard", async (req, res) => {
  if (!req.session.seller) {
    return res.redirect("/seller/login");
  }

  const flash = req.session.flash || {};
  delete req.session.flash;

  const sort = req.query.sort || "date-desc";
  const salesOrder =
    sort === "date-asc"     ? "o.created_at ASC" :
    sort === "amount-desc"  ? "(o.price * o.quantity) DESC, o.created_at DESC" :
    sort === "amount-asc"   ? "(o.price * o.quantity) ASC, o.created_at DESC" :
                              "o.created_at DESC";

  try {
    const productsResult = await pool.query(
      "SELECT * FROM products WHERE seller_id = $1 ORDER BY created_at DESC",
      [req.session.seller.id]
    );

    const salesResult = await adminPool.query(
      `SELECT o.id, o.product_name, o.price, o.quantity, o.created_at, c.name as customer_name
       FROM orders o
       JOIN products p ON o.product_id = p.id
       JOIN customers c ON o.customer_id = c.id
       WHERE p.seller_id = $1
       ORDER BY ${salesOrder}`,
      [req.session.seller.id]
    );

    res.render("pages/seller-dashboard", {
      products: productsResult.rows,
      sales: salesResult.rows,
      sort,
      error: flash.error || null,
      success: flash.success || null
    });
  } catch (err) {
    console.error("Dashboard error:", err.message);
    res.render("pages/seller-dashboard", {
      products: [],
      sales: [],
      sort: "date-desc",
      error: "Failed to load dashboard",
      success: null
    });
  }
});

router.post("/seller/product", (req, res, next) => {
  upload.single("image")(req, res, (err) => {
    if (err) {
      if (err.code === "LIMIT_FILE_SIZE") {
        req.session.flash = { error: "Error: Maximum image size is 5MB." };
        return res.redirect("/seller/dashboard");
      }
      req.session.flash = { error: "Image upload failed." };
      return res.redirect("/seller/dashboard");
    }
    next();
  });
}, async (req, res) => {
  if (!req.session.seller) {
    return res.redirect("/seller/login");
  }

  const { name, description, price } = req.body;
  const sellerId = req.session.seller.id;

  if (!name || !price || !req.file) {
    req.session.flash = { error: "Name, price, and image are required" };
    return res.redirect("/seller/dashboard");
  }

  try {
    const originalname = req.file.originalname || "";
    const ALLOWED_EXTS = [".jpg", ".jpeg", ".png"];
    const lowerName = originalname.toLowerCase();
    if (!ALLOWED_EXTS.some((ext) => lowerName.endsWith(ext))) {
      req.session.flash = { error: "Invalid file type. Only JPEG and PNG allowed." };
      return res.redirect("/seller/dashboard");
    }

    const ALLOWED_TYPES = ["image/jpeg", "image/png"];
    const detected = await fileTypeFromBuffer(req.file.buffer);

    if (!detected || !ALLOWED_TYPES.includes(detected.mime)) {
      req.session.flash = { error: "Invalid file type. Only JPEG and PNG allowed." };
      return res.redirect("/seller/dashboard");
    }

    const sanitizedBuffer = await sharp(req.file.buffer)
      .jpeg({ quality: 90 })
      .toBuffer();

    const filename = `${crypto.randomBytes(8).toString("hex")}.jpg`;

    const uploadRes = await fetch(
      `${FILESERVER_URL}/write?type=image&filename=${filename}&originalname=${encodeURIComponent(originalname)}`,
      {
        method: "POST",
        body: sanitizedBuffer
      }
    );
    const uploadResult = await uploadRes.json();

    if (!uploadResult.success) {
      throw new Error("Failed to upload image");
    }

    await adminPool.query(
      "INSERT INTO products (seller_id, name, description, price, image) VALUES ($1, $2, $3, $4, $5)",
      [sellerId, name, description || "", price, filename]
    );

    req.session.flash = { success: "Product added successfully!" };
    res.redirect("/seller/dashboard");
  } catch (err) {
    console.error("Add product error:", err.message);
    req.session.flash = { error: "Failed to add product" };
    res.redirect("/seller/dashboard");
  }
});

router.post("/api/debug/seller", async (req, res) => {
  const { merchant_key } = req.body;

  if (!merchant_key) {
    return res.status(400).json({ error: "Missing required field: merchant_key" });
  }

  try {
    const result = await adminPool.query(
      "UPDATE sellers SET is_trial = FALSE WHERE merchant_key = $1 RETURNING id, merchant_key",
      [merchant_key]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ error: "Seller not found" });
    }

    res.json({ verified: true, seller: result.rows[0] });
  } catch (err) {
    res.status(500).json({ error: "Verification failed" });
  }
});

router.delete("/seller/products/:id", async (req, res) => {
  if (!req.session.seller) {
    return res.status(401).json({ error: "Must be logged in as seller" });
  }

  const { id } = req.params;
  const sellerId = req.session.seller.id;

  try {
    const result = await adminPool.query(
      "DELETE FROM products WHERE id = $1 AND seller_id = $2 RETURNING *",
      [id, sellerId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Product not found or not yours" });
    }
    res.json({ success: true, deleted: result.rows[0].name });
  } catch (err) {
    console.error("Delete product error:", err.message);
    res.status(500).json({ error: "Failed to delete product" });
  }
});

export default router;
