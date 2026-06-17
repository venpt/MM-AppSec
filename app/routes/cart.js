import { Router } from "express";
import pool from "../config/db.js";
import { generateTrackingNumber, addShipment } from "./shipping.js";

const router = Router();

const COUPON_CODES = {
  "NEWS20": { discount: 0.20, description: "20% off for newsletter subscribers" }
};

function generateGiftCardCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const segments = [];
  for (let s = 0; s < 4; s++) {
    let segment = "";
    for (let i = 0; i < 4; i++) {
      segment += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    segments.push(segment);
  }
  return segments.join("-");
}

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

router.post("/cart/checkout", async (req, res) => {
  if (!req.session.customer) {
    return res.status(401).json({ error: "Must be logged in to checkout" });
  }

  const { cartItems, couponCode } = req.body;

  if (!Array.isArray(cartItems) || cartItems.length === 0) {
    return res.status(400).json({ error: "Cart is empty" });
  }

  for (const item of cartItems) {
    if (!item.quantity || item.quantity <= 0) {
      return res.status(400).json({ error: "Quantity must be greater than zero" });
    }
  }

  req.session.cart = cartItems.map(item => ({
    id: Number(item.id),
    quantity: Number(item.quantity)
  }));

  let discountPercent = 0;
  if (couponCode) {
    const coupon = COUPON_CODES[couponCode.toUpperCase()];
    if (coupon) {
      discountPercent = coupon.discount;
    }
  }

  const addressCheck = await pool.query(
    "SELECT shipping_address, shipping_city, shipping_state, shipping_postal, shipping_country FROM customers WHERE id = $1",
    [req.session.customer.id]
  );
  const addr = addressCheck.rows[0];
  if (!addr || !addr.shipping_address || !addr.shipping_city || !addr.shipping_postal) {
    return res.status(400).json({ error: "Shipping details required" });
  }

  try {
    let serverCalculatedTotal = 0;
    const verifiedItems = [];

    for (var i = 0; i < cartItems.length; i++) {
      var item = cartItems[i];

      const productResult = await pool.query(
        `SELECT p.id, p.name, p.price, p.seller_id, p.min_rank, s.is_trial
         FROM products p
         JOIN sellers s ON p.seller_id = s.id
         WHERE p.id = $1`,
        [item.id]
      );

      if (productResult.rows.length === 0) {
        return res.status(400).json({ error: `Product ${item.id} not found` });
      }

      if (productResult.rows[0].is_trial) {
        if (!req.session.seller || req.session.seller.id !== productResult.rows[0].seller_id) {
          return res.status(400).json({ error: "Trial product - only the seller can interact with this item" });
        }
      }

      if (productResult.rows[0].min_rank) {
        const requiredRankIndex = getRankIndex(productResult.rows[0].min_rank);
        const customerData = await pool.query(
          "SELECT membership_expires_at, membership_points FROM customers WHERE id = $1",
          [req.session.customer.id]
        );
        const { membership_expires_at, membership_points } = customerData.rows[0];
        const hasActiveMembership = membership_expires_at && new Date(membership_expires_at) > new Date();

        if (!hasActiveMembership) {
          return res.status(400).json({ error: "Exclusive product requires active membership" });
        }

        const userRankIndex = getUserRankIndex(membership_points || 0);
        if (userRankIndex < requiredRankIndex) {
          return res.status(400).json({ error: `Product requires ${productResult.rows[0].min_rank} rank or higher` });
        }
      }

      if (item.quantity <= 0) {
        return res.status(400).json({ error: "Quantity must be greater than zero" });
      }

      const product = productResult.rows[0];
      const price = Number(product.price);
      serverCalculatedTotal += price * item.quantity;

      verifiedItems.push({
        id: product.id,
        name: product.name,
        price: price,
        quantity: item.quantity,
        seller_id: product.seller_id
      });
    }

    const discountAmount = serverCalculatedTotal * discountPercent;
    const finalTotal = serverCalculatedTotal - discountAmount;

    const balanceResult = await pool.query(
      "SELECT balance FROM customers WHERE id = $1",
      [req.session.customer.id]
    );

    const currentBalance = Number(balanceResult.rows[0].balance);

    if (currentBalance < finalTotal) {
      return res.status(400).json({ error: "Insufficient funds" });
    }

    req.session.pendingOrder = {
      items: verifiedItems,
      subtotal: serverCalculatedTotal,
      discountPercent: discountPercent,
      discountAmount: discountAmount,
      finalTotal: finalTotal,
      shippingAddress: addr
    };

    res.json({
      success: true,
      redirect: "/cart/checkout?order=true",
      orderSummary: {
        itemCount: verifiedItems.length,
        subtotal: serverCalculatedTotal.toFixed(2),
        discount: discountAmount.toFixed(2),
        total: finalTotal.toFixed(2)
      }
    });
  } catch (err) {
    console.error("Checkout error:", err.message);
    res.status(500).json({ error: "Checkout failed" });
  }
});

router.get("/cart/checkout", async (req, res) => {
  if (!req.session.customer) {
    return res.redirect("/customer/login");
  }

  if (req.query.order !== "true") {
    return res.redirect("/");
  }

  let orderData = req.session.pendingOrder;

  if (!orderData) {
    try {
      const cartItems = req.session.cart || [];

      if (cartItems.length === 0) {
        return res.render("pages/order-confirmation", {
          success: false,
          error: "No items to process",
          order: null
        });
      }

      let total = 0;
      const processedItems = [];

      for (const item of cartItems) {
        const productResult = await pool.query(
          `SELECT p.id, p.name, p.price, p.seller_id, p.min_rank, s.is_trial
           FROM products p
           JOIN sellers s ON p.seller_id = s.id
           WHERE p.id = $1`,
          [item.id]
        );

        if (productResult.rows.length > 0) {
          const product = productResult.rows[0];

          if (product.is_trial) {
            if (!req.session.seller || req.session.seller.id !== product.seller_id) {
              return res.render("pages/order-confirmation", {
                success: false,
                error: "Trial product - only the seller can interact with this item",
                order: null
              });
            }
          }

          if (product.min_rank) {
            const requiredRankIndex = getRankIndex(product.min_rank);
            const customerData = await pool.query(
              "SELECT membership_expires_at, membership_points FROM customers WHERE id = $1",
              [req.session.customer.id]
            );
            const { membership_expires_at, membership_points } = customerData.rows[0];
            const hasActiveMembership = membership_expires_at && new Date(membership_expires_at) > new Date();

            if (!hasActiveMembership) {
              return res.render("pages/order-confirmation", {
                success: false,
                error: "Exclusive product requires active membership",
                order: null
              });
            }

            const userRankIndex = getUserRankIndex(membership_points || 0);
            if (userRankIndex < requiredRankIndex) {
              return res.render("pages/order-confirmation", {
                success: false,
                error: `Product requires ${product.min_rank} rank or higher`,
                order: null
              });
            }
          }

          const price = Number(product.price);
          total += price * item.quantity;
          processedItems.push({
            id: product.id,
            name: product.name,
            price: price,
            quantity: item.quantity,
            seller_id: product.seller_id
          });
        }
      }

      if (processedItems.length === 0) {
        return res.render("pages/order-confirmation", {
          success: false,
          error: "No valid items to process",
          order: null
        });
      }

      const addressCheck = await pool.query(
        "SELECT shipping_address, shipping_city, shipping_state, shipping_postal, shipping_country FROM customers WHERE id = $1",
        [req.session.customer.id]
      );

      orderData = {
        items: processedItems,
        subtotal: total,
        discountPercent: 0,
        discountAmount: 0,
        finalTotal: total,
        shippingAddress: addressCheck.rows[0]
      };
    } catch (err) {
      console.error("Order confirmation error:", err.message);
      return res.render("pages/order-confirmation", {
        success: false,
        error: "Failed to process order",
        order: null
      });
    }
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const balanceResult = await client.query(
      "SELECT balance FROM customers WHERE id = $1 FOR UPDATE",
      [req.session.customer.id]
    );
    const currentBalance = Number(balanceResult.rows[0].balance);

    const newBalance = currentBalance - orderData.finalTotal;

    await client.query(
      "UPDATE customers SET balance = $1 WHERE id = $2",
      [newBalance, req.session.customer.id]
    );

    const generatedGiftCards = [];
    for (const orderItem of orderData.items) {
      await client.query(
        "INSERT INTO orders (customer_id, product_id, product_name, price, quantity) VALUES ($1, $2, $3, $4, $5)",
        [req.session.customer.id, orderItem.id, orderItem.name, orderItem.price, orderItem.quantity]
      );

      if (orderItem.seller_id === 1 && orderItem.name === "MengskMart Gift Card") {
        for (let gc = 0; gc < orderItem.quantity; gc++) {
          const giftCardCode = generateGiftCardCode();
          await client.query(
            "INSERT INTO gift_cards (code, amount, customer_id, rank_achieved, is_used) VALUES ($1, $2, $3, NULL, FALSE)",
            [giftCardCode, orderItem.price, req.session.customer.id]
          );
          generatedGiftCards.push({ code: giftCardCode, amount: orderItem.price });
        }
      }
    }

    const pointsEarned = Math.floor(orderData.finalTotal * 25);
    if (pointsEarned > 0) {
      await client.query(
        "UPDATE customers SET membership_points = membership_points + $1 WHERE id = $2",
        [pointsEarned, req.session.customer.id]
      );
    }

    await client.query("COMMIT");

    req.session.customer.balance = newBalance.toFixed(2);
    delete req.session.pendingOrder;
    delete req.session.cart;

    const tracking = generateTrackingNumber();
    const productList = orderData.items.map(item => `x${item.quantity} ${item.name}`).join(", ");
    const addr = orderData.shippingAddress;

    if (addr) {
      const shippingAddress = {
        street: addr.shipping_address,
        city: addr.shipping_city,
        state: addr.shipping_state,
        postal: addr.shipping_postal,
        country: addr.shipping_country
      };
      addShipment(tracking, req.session.customer.name, productList, shippingAddress);
    }

    res.render("pages/order-confirmation", {
      success: true,
      error: null,
      order: {
        items: orderData.items,
        subtotal: orderData.subtotal.toFixed(2),
        discount: orderData.discountAmount.toFixed(2),
        total: orderData.finalTotal.toFixed(2),
        newBalance: newBalance.toFixed(2),
        pointsEarned: pointsEarned,
        tracking: tracking,
        giftCards: generatedGiftCards
      }
    });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Order processing error:", err.message);
    res.render("pages/order-confirmation", {
      success: false,
      error: "Failed to process order: " + err.message,
      order: null
    });
  } finally {
    client.release();
  }
});

export default router;
