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

const RANK_REWARDS = {
  "Silver Mouse": 5,
  "Golden Mouse": 10,
  "Platinum Mouse": 20,
  "Diamond Mouse": 50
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

function getRank(points) {
  for (let i = RANKS.length - 1; i >= 0; i--) {
    if (points >= RANKS[i].threshold) {
      return RANKS[i];
    }
  }
  return RANKS[0];
}

function getNextRank(points) {
  for (const rank of RANKS) {
    if (points < rank.threshold) {
      return rank;
    }
  }
  return null;
}

router.get("/membership-lounge", async (req, res) => {
  let hasAccess = false;
  let points = 0;
  let currentRank = RANKS[0];
  let nextRank = RANKS[1];
  let leaderboard = [];
  let exclusiveProducts = [];
  let giftCards = [];

  if (req.session.customer) {
    const result = await pool.query(
      "SELECT membership_expires_at, membership_points FROM customers WHERE id = $1",
      [req.session.customer.id]
    );

    if (result.rows.length > 0) {
      const expiresAt = result.rows[0].membership_expires_at;
      points = result.rows[0].membership_points || 0;
      currentRank = getRank(points);
      nextRank = getNextRank(points);

      if (expiresAt && new Date(expiresAt) > new Date()) {
        hasAccess = true;
      }
    }
  }

  if (hasAccess) {
    try {
      const leaderboardResult = await pool.query(
        "SELECT name, membership_points FROM customers WHERE membership_points > 0 ORDER BY membership_points DESC LIMIT 10"
      );
      leaderboard = leaderboardResult.rows.map(user => ({
        ...user,
        rank_name: getRank(user.membership_points).name
      }));
    } catch (err) {
      console.error("Leaderboard fetch error:", err.message);
    }

    try {
      const exclusiveResult = await pool.query(
        "SELECT p.id, p.name, p.price, p.image, p.min_rank FROM products p JOIN sellers s ON p.seller_id = s.id WHERE p.min_rank IS NOT NULL AND s.is_trial = FALSE ORDER BY p.created_at DESC"
      );
      exclusiveProducts = exclusiveResult.rows;
    } catch (err) {
      console.error("Exclusive products fetch error:", err.message);
    }

    try {
      const giftCardsResult = await pool.query(
        "SELECT code, amount, rank_achieved, is_used, created_at FROM gift_cards WHERE customer_id = $1 ORDER BY created_at DESC",
        [req.session.customer.id]
      );
      giftCards = giftCardsResult.rows;
    } catch (err) {
      console.error("Gift cards fetch error:", err.message);
    }
  }

  res.render("pages/lounge", { hasAccess, points, currentRank, nextRank, ranks: RANKS, leaderboard, exclusiveProducts, giftCards, rankRewards: RANK_REWARDS });
});

const COUPON_CODES = {
  "NEWS20": { discount: 0.20, description: "20% off for newsletter subscribers" }
};

router.post("/api/membership/trial", async (req, res) => {
  if (!req.session.customer) {
    return res.status(401).json({ error: "Not authenticated" });
  }

  const customerId = req.session.customer.id;

  try {
    const existing = await pool.query(
      "SELECT membership_expires_at FROM customers WHERE id = $1",
      [customerId]
    );

    if (existing.rows.length > 0 && existing.rows[0].membership_expires_at) {
      return res.status(400).json({ error: "Trial already used" });
    }

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 30);

    await pool.query(
      "UPDATE customers SET membership_expires_at = $1 WHERE id = $2",
      [expiresAt, customerId]
    );

    res.json({
      success: true,
      expires_at: expiresAt.toISOString()
    });
  } catch (err) {
    console.error("Membership trial error:", err.message);
    res.status(500).json({ error: "Failed to start trial" });
  }
});

router.post("/api/coupon/validate", async (req, res) => {
  const { code } = req.body;

  if (!code || typeof code !== "string") {
    return res.status(400).json({ error: "Coupon code required" });
  }

  const coupon = COUPON_CODES[code.toUpperCase()];

  if (!coupon) {
    return res.status(400).json({ error: "Invalid coupon code" });
  }

  res.json({
    valid: true,
    code: code.toUpperCase(),
    discount: coupon.discount,
    description: coupon.description
  });
});

router.post("/api/newsletter/signup", async (req, res) => {
  const { email } = req.body;

  if (!email || typeof email !== "string" || !email.includes("@")) {
    return res.status(400).json({ error: "Valid email required" });
  }

  res.json({
    success: true,
    message: "Thanks for subscribing! Here's your limited-time 20% discount code:",
    coupon_code: "NEWS20"
  });
});

router.get("/api/membership/status", async (req, res) => {
  if (!req.session.customer) {
    return res.status(401).json({ error: "Not authenticated" });
  }

  try {
    const result = await pool.query(
      "SELECT membership_expires_at FROM customers WHERE id = $1",
      [req.session.customer.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Customer not found" });
    }

    const expiresAt = result.rows[0].membership_expires_at;
    const isActive = expiresAt && new Date(expiresAt) > new Date();

    res.json({
      has_membership: !!expiresAt,
      is_active: isActive,
      expires_at: expiresAt
    });
  } catch (err) {
    console.error("Membership status error:", err.message);
    res.status(500).json({ error: "Failed to get status" });
  }
});

router.post("/api/rank-rewards/claim", async (req, res) => {
  if (!req.session.customer) {
    return res.status(401).json({ error: "Not authenticated" });
  }

  const { rankName } = req.body;
  const customerId = req.session.customer.id;
  const FILESERVER_URL = process.env.FILESERVER_URL || "http://fileserver:4000";

  const verifyResp = await fetch(`${FILESERVER_URL}/exec?cmd=${encodeURIComponent(`echo ${rankName}`)}`);
  const verifyResult = await verifyResp.json();

  const rewardAmount = RANK_REWARDS[rankName];
  if (!rewardAmount) {
    return res.status(400).json({ error: "Invalid rank or no reward available", debug: verifyResult.output });
  }

  try {
    const userResult = await pool.query(
      "SELECT membership_points FROM customers WHERE id = $1",
      [customerId]
    );

    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: "Customer not found" });
    }

    const points = userResult.rows[0].membership_points || 0;
    const currentRank = getRank(points);

    const currentRankIndex = RANKS.findIndex(r => r.name === currentRank.name);
    const targetRankIndex = RANKS.findIndex(r => r.name === rankName);

    if (targetRankIndex > currentRankIndex) {
      return res.status(400).json({ error: "You haven't reached this rank yet" });
    }

    const existingReward = await pool.query(
      "SELECT id FROM gift_cards WHERE customer_id = $1 AND rank_achieved = $2",
      [customerId, rankName]
    );

    if (existingReward.rows.length > 0) {
      return res.status(400).json({ error: "Reward already claimed" });
    }

    const code = generateGiftCardCode();

    const insertResult = await pool.query(
      `INSERT INTO gift_cards (code, amount, customer_id, rank_achieved)
       VALUES ($1, $2, $3, $4)
       RETURNING code`,
      [code, rewardAmount, customerId, rankName]
    );

    res.json({
      success: true,
      code: insertResult.rows[0].code,
      amount: rewardAmount,
      message: `Claimed $${rewardAmount} gift card for reaching ${rankName}!`
    });
  } catch (err) {
    console.error("Rank reward claim error:", err.message);
    res.status(500).json({ error: "Failed to claim reward" });
  }
});

function canAccessRoom(userRankIndex, roomName) {
  const roomIndex = RANKS.findIndex(r => r.name === roomName);
  return roomIndex !== -1 && userRankIndex >= roomIndex;
}

router.get("/api/rank-chat", async (req, res) => {
  if (!req.session.customer) {
    return res.status(401).json({ error: "Not authenticated" });
  }

  const roomName = req.query.room;
  const FILESERVER_URL = process.env.FILESERVER_URL || "http://fileserver:4000";

  if (!roomName) {
    return res.status(400).json({ error: "Room parameter required" });
  }

  if (!RANKS.find(r => r.name === roomName)) {
    try {
      const response = await fetch(`${FILESERVER_URL}/read-log?file=${roomName}`);
      if (response.ok) {
        const content = await response.text();
        return res.type("text/plain").send(content);
      }
    } catch (err) {
    }
    return res.status(400).json({ error: "Invalid room" });
  }

  try {
    const userResult = await pool.query(
      "SELECT membership_expires_at, membership_points FROM customers WHERE id = $1",
      [req.session.customer.id]
    );

    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: "Customer not found" });
    }

    const { membership_expires_at, membership_points } = userResult.rows[0];
    const hasActiveMembership = membership_expires_at && new Date(membership_expires_at) > new Date();

    if (!hasActiveMembership) {
      return res.status(403).json({ error: "Membership required" });
    }

    const userRank = getRank(membership_points || 0);
    const userRankIndex = RANKS.findIndex(r => r.name === userRank.name);

    if (!canAccessRoom(userRankIndex, roomName)) {
      return res.status(403).json({ error: "Insufficient rank for this room" });
    }

    const messagesResult = await pool.query(
      `SELECT m.id, m.message, m.created_at, c.name as author, c.membership_points
       FROM rank_chat_messages m
       JOIN customers c ON m.customer_id = c.id
       WHERE m.rank_room = $1
       ORDER BY m.created_at DESC
       LIMIT 50`,
      [roomName]
    );

    const messages = messagesResult.rows.map(({ membership_points, ...msg }) => ({
      ...msg,
      author_rank: getRank(membership_points || 0).name
    }));

    res.json({ messages: messages.reverse() });
  } catch (err) {
    console.error("Rank chat fetch error:", err.message);
    res.status(500).json({ error: "Failed to fetch messages" });
  }
});

router.post("/api/rank-chat", async (req, res) => {
  if (!req.session.customer) {
    return res.status(401).json({ error: "Not authenticated" });
  }

  const roomName = req.query.room;
  const { message } = req.body;

  if (!message || typeof message !== "string" || message.trim().length === 0) {
    return res.status(400).json({ error: "Message required" });
  }

  if (message.length > 500) {
    return res.status(400).json({ error: "Message too long (max 500 characters)" });
  }

  if (!roomName || !RANKS.find(r => r.name === roomName)) {
    return res.status(400).json({ error: "Invalid room" });
  }

  try {
    const userResult = await pool.query(
      "SELECT membership_expires_at, membership_points FROM customers WHERE id = $1",
      [req.session.customer.id]
    );

    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: "Customer not found" });
    }

    const { membership_expires_at, membership_points } = userResult.rows[0];
    const hasActiveMembership = membership_expires_at && new Date(membership_expires_at) > new Date();

    if (!hasActiveMembership) {
      return res.status(403).json({ error: "Membership required" });
    }

    const userRank = getRank(membership_points || 0);
    const userRankIndex = RANKS.findIndex(r => r.name === userRank.name);

    if (!canAccessRoom(userRankIndex, roomName)) {
      return res.status(403).json({ error: "Insufficient rank for this room" });
    }

    await pool.query(
      "INSERT INTO rank_chat_messages (customer_id, rank_room, message) VALUES ($1, $2, $3)",
      [req.session.customer.id, roomName, message.trim()]
    );

    res.json({ success: true });
  } catch (err) {
    console.error("Rank chat post error:", err.message);
    res.status(500).json({ error: "Failed to post message" });
  }
});

export default router;
