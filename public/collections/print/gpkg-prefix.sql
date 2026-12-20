-- SQLite. Replace features and geom with your actual table and BLOB column.
-- For a trusted, read-only copy. Samples up to 20 non-NULL BLOBs in no fixed order.
-- Assumes standard, correctly encoded GeoPackage geometries. Not a validator.
-- Returns synthetic prefixes, not geometries. SRS ID and type remain visible.
WITH sample AS (
  SELECT substr(geom, 1, 77) AS b
  FROM features WHERE typeof(geom) = 'blob'
  LIMIT 20
), sized AS (
  SELECT b, CASE
    WHEN hex(substr(b,4,1)) IN ('00','01','10','11') THEN 0
    WHEN hex(substr(b,4,1)) IN ('02','03') THEN 32
    WHEN hex(substr(b,4,1)) IN ('04','05','06','07') THEN 48
    WHEN hex(substr(b,4,1)) IN ('08','09') THEN 64
  END AS n
  FROM sample WHERE hex(substr(b,1,3)) = '475000'
)
SELECT 8+n AS wkb_offset, 9+n AS sqlite_position,
       hex(substr(b,1,8)) || hex(zeroblob(n)) ||
       hex(substr(b,9+n,5)) AS synthetic_prefix_hex
FROM sized
WHERE length(b) >= 13+n AND hex(substr(b,9+n,1)) IN ('00','01');
