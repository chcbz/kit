CREATE TABLE direct_orders(billing_code TEXT, shipping_code TEXT);
CREATE TABLE staged_orders(billing_code TEXT, shipping_code TEXT);
CREATE TABLE incoming(shipping_code TEXT, billing_code TEXT);
INSERT INTO direct_orders VALUES ('SHIP-482','BILL-728');
INSERT INTO incoming VALUES ('SHIP-482','BILL-728');
INSERT INTO staged_orders(billing_code, shipping_code)
SELECT billing_code, shipping_code FROM incoming;
SELECT 'positional' AS route, billing_code, shipping_code FROM direct_orders
UNION ALL
SELECT 'named copy', billing_code, shipping_code FROM staged_orders;
