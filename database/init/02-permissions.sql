GRANT CONNECT ON DATABASE mengsk_db TO app_user;
GRANT USAGE ON SCHEMA public TO app_user;

GRANT SELECT, INSERT, UPDATE ON customers TO app_user;

GRANT SELECT ON sellers TO app_user;

GRANT SELECT ON products TO app_user;
GRANT INSERT, DELETE ON products TO app_admin;

GRANT SELECT, INSERT, DELETE ON comments TO app_user;

GRANT SELECT, INSERT, DELETE ON orders TO app_user;

GRANT SELECT, INSERT, UPDATE, DELETE ON support_tickets TO app_user;

GRANT SELECT, INSERT, DELETE ON wishlists TO app_user;

GRANT SELECT, INSERT, UPDATE ON gift_cards TO app_user;

GRANT SELECT, INSERT ON rank_chat_messages TO app_user;

GRANT SELECT ON moderators TO app_user;

GRANT SELECT, INSERT, UPDATE, DELETE ON articles TO app_user;

GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO app_user;

GRANT CONNECT ON DATABASE mengsk_db TO app_admin;
GRANT USAGE ON SCHEMA public TO app_admin;
GRANT SELECT, UPDATE, DELETE ON customers TO app_admin;
GRANT SELECT, DELETE ON orders TO app_admin;
GRANT SELECT, DELETE ON comments TO app_admin;
GRANT SELECT, INSERT, UPDATE, DELETE ON sellers TO app_admin;
GRANT SELECT ON products TO app_admin;
GRANT SELECT, UPDATE ON moderators TO app_admin;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO app_admin;
