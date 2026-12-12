.bail on
.mode csv
.headers on
CREATE TABLE direct_import (sku TEXT, retail_price TEXT);
CREATE TABLE raw_csv (retail_price TEXT, sku TEXT);
CREATE TABLE named_copy (sku TEXT, retail_price TEXT);
.import --skip 1 sqlite-import-reversed-header.csv direct_import
.import --skip 1 sqlite-import-reversed-header.csv raw_csv
INSERT INTO named_copy (sku, retail_price)
  SELECT sku, retail_price FROM raw_csv;
SELECT 'direct' AS route, sku, retail_price FROM direct_import
UNION ALL
SELECT 'staging', sku, retail_price FROM named_copy;
