CREATE TABLE IF NOT EXISTS sellers (
    id SERIAL PRIMARY KEY,
    merchant_key VARCHAR(255) NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL,
    is_trial BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO sellers (merchant_key, password) VALUES ('ZQ525-628-33', '$2b$10$EDTA4Cq.CMUDSLuRYdy3euS73hummCu73Xznuwr7VX4HXjdg4JKWe');

CREATE TABLE IF NOT EXISTS products (
    id SERIAL PRIMARY KEY,
    seller_id INTEGER REFERENCES sellers(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    description TEXT DEFAULT '',
    image VARCHAR(255) NOT NULL DEFAULT 'black.jpg',
    price DECIMAL(10, 2) NOT NULL,
    min_rank VARCHAR(50) DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS customers (
    id SERIAL PRIMARY KEY,
    username VARCHAR(255) NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL,
    name VARCHAR(255) NOT NULL,
    balance DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    remember_token VARCHAR(6),
    membership_expires_at TIMESTAMP DEFAULT NULL,
    membership_points INTEGER DEFAULT 0,
    shipping_name VARCHAR(255),
    shipping_address VARCHAR(255),
    shipping_city VARCHAR(100),
    shipping_state VARCHAR(100),
    shipping_postal VARCHAR(20),
    shipping_country VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO customers (username, password, name, balance, shipping_name, shipping_address, shipping_city, shipping_state, shipping_postal, shipping_country) VALUES ('hmmuser', '55_Gree#d1sG00d!', 'Lee Young-ho', 250.00, 'Lee Young-ho', 'Gangnam Street, Apt TT', 'Seoul', 'SK', '06311', 'South Korea');

CREATE TABLE IF NOT EXISTS comments (
    id SERIAL PRIMARY KEY,
    product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    comment TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS orders (
    id SERIAL PRIMARY KEY,
    customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
    product_name VARCHAR(255) NOT NULL,
    price DECIMAL(10, 2) NOT NULL,
    quantity INTEGER NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO products (seller_id, name, description, price, image) VALUES
    (1, 'TKL Mechanical Keyboard', 'A versatile item perfect for everyday use.', 59.99, 'black.jpg'),
    (1, 'Pro Ergo Wireless Mouse', 'Premium quality with exceptional durability.', 53.99, 'black.jpg'),
    (1, 'Slim 7-in-1 USB-C Hub', 'Sleek design meets practical functionality.', 39.99, 'black.jpg'),
    (1, '64GB Pocket USB-C Flash Drive', 'Compact and lightweight for easy portability.', 15.99, 'black.jpg'),
    (1, 'Greenblain 2TB NVMe Gen4 SSD', 'Top-of-the-line features for demanding users.', 232.99, 'black.jpg'),
    (1, 'Mengsk Eco Desk Mat', 'Eco-friendly materials with modern aesthetics.', 21.91, 'black.jpg'),
    (1, 'Wired Optical Mouse', 'Budget-friendly without compromising quality.', 14.99, 'black.jpg'),
    (1, 'Braided HDMI 2.1 Cable (2m)', 'Reliable style that never goes out of fashion.', 20.99, 'black.jpg'),
    (1, 'AirZap Bluetooth 5.3 Adapter', 'Innovative technology for enhanced performance.', 22.99, 'black.jpg'),
    (1, 'StreamPro 1080p Webcam', 'Professional grade for serious enthusiasts.', 99.99, 'black.jpg'),
    (1, '10-Pack Velcro Cable Ties', 'Simple yet effective for basic needs.', 2.99, 'black.jpg'),
    (1, 'Memory Foam Wrist Rest', 'Reliable and built to last for years.', 13.99, 'black.jpg'),
    (1, 'ChillBase Laptop Cooling Pad', 'Great value with impressive features.', 10.99, 'black.jpg'),
    (1, 'MengskMart Gift Card', 'A $10 store credit gift card.', 10.00, 'black.jpg');

INSERT INTO products (seller_id, name, description, price, image, min_rank) VALUES
    (1, 'Silver Elite Headphones', 'Premium audio experience for Silver members and above.', 79.99, 'black.jpg', 'Silver Mouse'),
    (1, 'Silver Gaming Mousepad', 'Extended mousepad with precision tracking.', 29.99, 'black.jpg', 'Silver Mouse'),
    (1, 'Golden Wireless Charger', 'Fast wireless charging for Golden members.', 49.99, 'black.jpg', 'Golden Mouse'),
    (1, 'Golden Smart Watch', 'Feature-packed smartwatch exclusive to Golden rank.', 199.99, 'black.jpg', 'Golden Mouse'),
    (1, 'Platinum Mechanical Keyboard', 'Cherry MX switches with RGB lighting.', 149.99, 'black.jpg', 'Platinum Mouse'),
    (1, 'Platinum VR Headset', 'Immersive virtual reality for Platinum members.', 399.99, 'black.jpg', 'Platinum Mouse'),
    (1, 'Diamond Collector Edition', 'Ultra-rare limited edition collectible.', 999.99, 'black.jpg', 'Diamond Mouse'),
    (1, 'Diamond Ultimate Bundle', 'The complete package for Diamond elite.', 1499.99, 'black.jpg', 'Diamond Mouse');

CREATE TABLE IF NOT EXISTS support_tickets (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    status VARCHAR(50) DEFAULT 'open',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS wishlists (
    id SERIAL PRIMARY KEY,
    customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(customer_id, product_id)
);

CREATE TABLE IF NOT EXISTS gift_cards (
    id SERIAL PRIMARY KEY,
    code VARCHAR(20) NOT NULL UNIQUE,
    amount DECIMAL(10, 2) NOT NULL,
    customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    rank_achieved VARCHAR(50) DEFAULT NULL,
    is_used BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    used_at TIMESTAMP DEFAULT NULL
);

CREATE UNIQUE INDEX unique_rank_reward ON gift_cards(customer_id, rank_achieved) WHERE rank_achieved IS NOT NULL;

CREATE TABLE IF NOT EXISTS rank_chat_messages (
    id SERIAL PRIMARY KEY,
    customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    rank_room VARCHAR(50) NOT NULL,
    message TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_rank_chat_room ON rank_chat_messages(rank_room, created_at DESC);

CREATE TABLE IF NOT EXISTS moderators (
    id SERIAL PRIMARY KEY,
    username VARCHAR(50) NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL,
    display_name VARCHAR(100),
    remember_token VARCHAR(64)
);

INSERT INTO moderators (username, password, display_name) VALUES ('mengskmart_blog', '$2b$12$BwIcp9gKeLdKyuHNMixyi.T8kpUlt3gNrzYJGkluVSIrL71bVQqA2', 'MengskMart_Blog');

CREATE TABLE IF NOT EXISTS articles (
    id SERIAL PRIMARY KEY,
    moderator_id INTEGER REFERENCES moderators(id) ON DELETE SET NULL,
    title VARCHAR(255) NOT NULL,
    slug VARCHAR(255) NOT NULL UNIQUE,
    content TEXT NOT NULL,
    summary TEXT,
    published BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO articles (moderator_id, title, slug, content, summary, published) VALUES
    (1, 'Welcome to MengskMart News', 'welcome-to-mengskmart-news', 'We are excited to launch our new blog section! Here you will find the latest updates about MengskMart, new product announcements, seller spotlights, and much more.

Stay tuned for weekly updates and exclusive behind-the-scenes content from our team.

Thank you for being part of the MengskMart community!', 'Introducing our new blog section with updates and announcements.', true),
    (1, 'Spring Sale Announcement', 'spring-sale-announcement', 'Get ready for our biggest sale of the season! Starting next week, enjoy up to 50% off on selected items across all categories.

## What to Expect
- Electronics deals
- Fashion discounts
- Home & Garden specials

Mark your calendars and prepare your wishlists. This is one sale you do not want to miss!

*Terms and conditions apply. While stocks last.*', 'Our biggest spring sale is coming next week with up to 50% off!', true),
    (1, 'New Seller Verification Process', 'new-seller-verification-process', 'We are implementing a new verification process for all sellers to ensure the highest quality standards on our platform.

## Changes Include
1. Identity verification
2. Business documentation review
3. Product quality checks

Existing sellers will be contacted individually for re-verification. New sellers will go through this process during registration.

These changes help protect both buyers and legitimate sellers.', 'Important updates to our seller verification process.', true),
    (1, 'Membership Program Update (Draft)', 'membership-program-update-draft', 'INTERNAL DRAFT - DO NOT PUBLISH

We are planning to introduce new membership tiers:
- Bronze: Free
- Silver: $9.99/month
- Gold: $19.99/month
- Platinum: $49.99/month

Internal pricing discussion needed before announcement.', 'Draft article about upcoming membership changes.', false);

CREATE INDEX idx_articles_published ON articles(published, created_at DESC);
CREATE INDEX idx_articles_slug ON articles(slug);

