-- нормалізований бренд для зіставлення товарів
ALTER TABLE products ALTER COLUMN ean TYPE VARCHAR(32);
ALTER TABLE products ADD COLUMN brand_norm VARCHAR(100);
UPDATE products SET brand_norm = lower(brand) WHERE brand IS NOT NULL;
