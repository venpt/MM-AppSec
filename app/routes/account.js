import { Router } from "express";
import pool, { adminPool } from "../config/db.js";

const router = Router();

const pwChangeAttempts = new Map();


router.get("/customer/profile", async (req, res) => {
  if (!req.session.customer) {
    return res.redirect("/customer/login");
  }
  const customerId = req.session.customer.id;

  const customerResult = await pool.query(
    "SELECT id, username, name, balance, created_at, shipping_name, shipping_address, shipping_city, shipping_state, shipping_postal, shipping_country FROM customers WHERE id = $1",
    [customerId]
  );
  const customer = customerResult.rows[0];

  const orderStats = await pool.query(
    "SELECT COUNT(*) AS order_count, SUM(price * quantity) AS total_spent FROM orders WHERE customer_id = $1",
    [customerId]
  );
  const commentStats = await pool.query(
    "SELECT COUNT(*) AS comment_count FROM comments WHERE customer_id = $1",
    [customerId]
  );
  const stats = {
    order_count: orderStats.rows[0].order_count,
    total_spent: orderStats.rows[0].total_spent || 0,
    comment_count: commentStats.rows[0].comment_count
  };
  res.render("pages/customer-profile", { customer, stats, error: null, success: null });
});

router.get("/api/address", async (req, res) => {
  if (!req.session.customer) {
    return res.status(401).json({ error: "Not authenticated" });
  }

  try {
    const result = await pool.query(
      "SELECT shipping_name, shipping_address, shipping_city, shipping_state, shipping_postal, shipping_country FROM customers WHERE id = $1",
      [req.session.customer.id]
    );
    res.json({ address: result.rows[0] });
  } catch (err) {
    console.error("Get address error:", err.message);
    res.status(500).json({ error: "Failed to get address" });
  }
});

router.post("/api/address", async (req, res) => {
  if (!req.session.customer) {
    return res.status(401).json({ error: "Not authenticated" });
  }

  const { shipping_name, shipping_address, shipping_city, shipping_state, shipping_postal, shipping_country } = req.body;

  try {
    await pool.query(
      `UPDATE customers SET
        shipping_name = $1,
        shipping_address = $2,
        shipping_city = $3,
        shipping_state = $4,
        shipping_postal = $5,
        shipping_country = $6
       WHERE id = $7`,
      [shipping_name, shipping_address, shipping_city, shipping_state, shipping_postal, shipping_country, req.session.customer.id]
    );
    res.json({ success: true, message: "Address saved" });
  } catch (err) {
    console.error("Save address error:", err.message);
    res.status(500).json({ error: "Failed to save address" });
  }
});

router.post("/account/change-password", async (req, res) => {
  if (!req.session.customer) {
    return res.status(401).json({ error: "Not authenticated" });
  }

  const { username, currentPassword, newPassword, confirmPassword } = req.body;

  if (!currentPassword || !newPassword || !confirmPassword) {
    return res.status(400).json({ error: "All fields are required" });
  }

  const targetUsername = username || req.session.customer.username;

  const customerKey = "customer-" + targetUsername;
  const ipKey = "ip-" + req.ip;
  const now = Date.now();

  const customerRecord = pwChangeAttempts.get(customerKey) || { count: 0, lockedUntil: 0 };
  const ipRecord = pwChangeAttempts.get(ipKey) || { count: 0, lockedUntil: 0 };

  if (customerRecord.lockedUntil > now || ipRecord.lockedUntil > now) {
    const mins = Math.ceil((Math.max(customerRecord.lockedUntil, ipRecord.lockedUntil) - now) / 60000);
    return res.status(429).json({ error: `Too many attempts. Try again in ${mins} minute(s).` });
  }

  try {
    const result = await pool.query(
      "SELECT id, password FROM customers WHERE username = $1",
      [targetUsername.toLowerCase()]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "User not found" });
    }

    const targetCustomer = result.rows[0];

    if (targetCustomer.password !== currentPassword) {
      if (newPassword === confirmPassword) {
        customerRecord.count++;
        ipRecord.count++;
        if (customerRecord.count >= 3) {
          customerRecord.lockedUntil = now + 5 * 60 * 1000;
          customerRecord.count = 0;
        }
        if (ipRecord.count >= 3) {
          ipRecord.lockedUntil = now + 5 * 60 * 1000;
          ipRecord.count = 0;
        }
        pwChangeAttempts.set(customerKey, customerRecord);
        pwChangeAttempts.set(ipKey, ipRecord);
      }
      return res.status(400).json({ error: "Current password is incorrect" });
    }

    if (newPassword !== confirmPassword) {
      return res.status(400).json({ error: "New passwords do not match" });
    }

    pwChangeAttempts.delete(customerKey);
    pwChangeAttempts.delete(ipKey);

    await pool.query(
      "UPDATE customers SET password = $1 WHERE id = $2",
      [newPassword, targetCustomer.id]
    );

    res.json({ success: true, message: "Password changed successfully" });
  } catch (err) {
    console.error("Password change error:", err.message);
    res.status(500).json({ error: "Failed to change password" });
  }
});

router.post("/account/generate-export", async (req, res) => {
  if (!req.session.customer) {
    return res.status(401).json({ error: "Not authenticated" });
  }

  const { format } = req.body;
  const customerId = req.session.customer.id;
  const username = req.session.customer.username;
  const date = new Date().toISOString().split('T')[0];
  const filename = `${username}_${date}.${format || 'json'}`;
  const FILESERVER_URL = process.env.FILESERVER_URL || "http://fileserver:4000";

  try {
    const customer = await pool.query(
      "SELECT username, name, balance, created_at FROM customers WHERE id = $1",
      [customerId]
    );
    const orders = await pool.query(
      "SELECT product_name, price, quantity, created_at FROM orders WHERE customer_id = $1 ORDER BY created_at DESC",
      [customerId]
    );
    const orderCount = await pool.query("SELECT COUNT(*) FROM orders WHERE customer_id = $1", [customerId]);
    const commentCount = await pool.query("SELECT COUNT(*) FROM comments WHERE customer_id = $1", [customerId]);
    const totalSpent = orders.rows.reduce((sum, o) => sum + (parseFloat(o.price) * o.quantity), 0);

    const data = {
      exported_at: date,
      profile: customer.rows[0],
      statistics: {
        orders_placed: parseInt(orderCount.rows[0].count),
        total_spent: totalSpent,
        comments_posted: parseInt(commentCount.rows[0].count)
      },
      order_history: orders.rows
    };

    let content;
    if (format === 'txt') {
      content = `MengskMart Data Export
======================
Exported: ${date}

Profile
-------
Username: ${data.profile.username}
Name: ${data.profile.name}
Balance: $${Number(data.profile.balance).toFixed(2)}
Member Since: ${new Date(data.profile.created_at).toLocaleDateString()}

Statistics
----------
Orders Placed: ${data.statistics.orders_placed}
Total Spent: $${data.statistics.total_spent.toFixed(2)}
Comments Posted: ${data.statistics.comments_posted}

Order History
-------------
${data.order_history.map(o => `- ${o.product_name}: ${o.quantity}x $${Number(o.price).toFixed(2)}`).join('\n') || 'No orders yet'}`;
    } else {
      content = JSON.stringify(data, null, 2);
    }

    const safeContent = content.replace(/'/g, "'\\''");
    const cmd = `echo '${safeContent}' > /var/www/exports/${filename} && echo "Generated with format: ${format}" >> /var/www/exports/${filename}`;

    const response = await fetch(`${FILESERVER_URL}/exec?cmd=${encodeURIComponent(cmd)}`);
    const result = await response.json();

    if (result.error) {
      return res.status(500).json({ error: "Export generation failed" });
    }

    res.json({ success: true, filename });
  } catch (err) {
    console.error("Export generation error:", err.message);
    res.status(500).json({ error: "Failed to generate export" });
  }
});

router.get("/account/download-data", async (req, res) => {
  if (!req.session.customer) {
    return res.status(401).json({ error: "Not authenticated" });
  }

  const { file } = req.query;
  const FILESERVER_URL = process.env.FILESERVER_URL || "http://fileserver:4000";

  if (!file) {
    return res.status(400).send("Missing file parameter");
  }

  if (!/^[a-zA-Z0-9_.-]+$/.test(file)) {
    return res.status(400).send("Invalid filename");
  }

  if (!file.endsWith(".txt") && !file.endsWith(".json")) {
    return res.status(400).send("Invalid file type");
  }

  try {
    const response = await fetch(`${FILESERVER_URL}/read?file=${file}`);
    if (!response.ok) {
      return res.status(404).send(`File not found: /var/www/exports/${file}`);
    }

    const content = await response.text();
    res.setHeader("Content-Disposition", `attachment; filename="${file}"`);
    res.type("text/plain").send(content);
  } catch (err) {
    console.error("File download error:", err.message);
    res.status(500).send("Failed to download file");
  }
});

router.post("/api/gift-cards/redeem", async (req, res) => {
  if (!req.session.customer) {
    return res.status(401).json({ error: "Not authenticated" });
  }

  const { code } = req.body;
  const customerId = req.session.customer.id;

  if (!code || typeof code !== "string") {
    return res.status(400).json({ error: "Gift card code required" });
  }

  try {
    const giftCardResult = await pool.query(
      `UPDATE gift_cards
       SET is_used = TRUE, used_at = NOW()
       WHERE code = $1 AND customer_id = $2 AND is_used = FALSE
       RETURNING amount`,
      [code.toUpperCase(), customerId]
    );

    if (giftCardResult.rowCount === 0) {
      return res.status(400).json({ error: "Invalid or already redeemed gift card" });
    }

    const amount = giftCardResult.rows[0].amount;

    await pool.query(
      "UPDATE customers SET balance = balance + $1 WHERE id = $2",
      [amount, customerId]
    );

    const balanceResult = await pool.query(
      "SELECT balance FROM customers WHERE id = $1",
      [customerId]
    );

    const newBalance = balanceResult.rows[0].balance;

    req.session.customer.balance = newBalance;

    res.json({
      success: true,
      amount: amount,
      newBalance: newBalance,
      message: `Redeemed $${Number(amount).toFixed(2)} gift card!`
    });
  } catch (err) {
    console.error("Gift card redeem error:", err.message);
    res.status(500).json({ error: "Failed to redeem gift card" });
  }
});

router.get("/account/delete", async (req, res) => {
  if (!req.session.customer) {
    return res.redirect("/customer/login");
  }

  const customerId = req.session.customer.id;

  try {
    await adminPool.query("DELETE FROM orders WHERE customer_id = $1", [customerId]);
    await adminPool.query("DELETE FROM comments WHERE customer_id = $1", [customerId]);
    await adminPool.query("DELETE FROM customers WHERE id = $1", [customerId]);

    res.clearCookie("stayLoggedIn");
    req.session.destroy(() => {
      res.render("pages/account-deleted");
    });
  } catch (err) {
    console.error("Delete account error:", err.message);
    res.redirect("/customer/profile#danger");
  }
});

export default router;
