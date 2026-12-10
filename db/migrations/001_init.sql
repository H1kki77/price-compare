-- початкова схема бази даних
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE users (
    id            SERIAL PRIMARY KEY,
    email         VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(100) NOT NULL,
    name          VARCHAR(100),
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE stores (
    id       SERIAL PRIMARY KEY,
    code     VARCHAR(20)  NOT NULL UNIQUE,
    name     VARCHAR(100) NOT NULL,
    website  VARCHAR(255) NOT NULL
);

CREATE TABLE categories (
    id    SERIAL PRIMARY KEY,
    name  VARCHAR(100) NOT NULL UNIQUE
);

CREATE TABLE products (
    id               SERIAL PRIMARY KEY,
    name             VARCHAR(300) NOT NULL,
    normalized_name  VARCHAR(300) NOT NULL,
    brand            VARCHAR(100),
    category_id      INTEGER REFERENCES categories(id) ON DELETE SET NULL,
    pack_qty         NUMERIC(10,3),
    pack_unit        VARCHAR(3) CHECK (pack_unit IN ('kg','l','pcs')),
    ean              VARCHAR(14),
    image_url        VARCHAR(500),
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX products_name_trgm ON products USING gin (normalized_name gin_trgm_ops);
CREATE INDEX products_ean ON products (ean) WHERE ean IS NOT NULL;
CREATE INDEX products_category ON products (category_id);

CREATE TABLE store_products (
    id            SERIAL PRIMARY KEY,
    store_id      INTEGER NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
    product_id    INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    external_id   VARCHAR(100) NOT NULL,
    title         VARCHAR(300) NOT NULL,
    url           VARCHAR(500),
    price         NUMERIC(10,2) NOT NULL CHECK (price >= 0),
    old_price     NUMERIC(10,2),
    is_available  BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (store_id, external_id)
);
CREATE INDEX store_products_product ON store_products (product_id);

CREATE TABLE price_history (
    id                SERIAL PRIMARY KEY,
    store_product_id  INTEGER NOT NULL REFERENCES store_products(id) ON DELETE CASCADE,
    price             NUMERIC(10,2) NOT NULL,
    old_price         NUMERIC(10,2),
    recorded_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX price_history_sp_time ON price_history (store_product_id, recorded_at);

CREATE TABLE cart_items (
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    product_id  INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    quantity    NUMERIC(8,3) NOT NULL DEFAULT 1 CHECK (quantity > 0),
    added_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, product_id)
);

CREATE TABLE favorites (
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    product_id  INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, product_id)
);

CREATE TABLE calculations (
    id             SERIAL PRIMARY KEY,
    user_id        INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    items_count    INTEGER NOT NULL,
    best_store_id  INTEGER REFERENCES stores(id),
    best_total     NUMERIC(10,2),
    savings        NUMERIC(10,2)
);
CREATE INDEX calculations_user_time ON calculations (user_id, created_at DESC);

CREATE TABLE calculation_items (
    calculation_id  INTEGER NOT NULL REFERENCES calculations(id) ON DELETE CASCADE,
    product_id      INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    name            VARCHAR(300) NOT NULL,
    quantity        NUMERIC(8,3) NOT NULL,
    PRIMARY KEY (calculation_id, product_id)
);

CREATE TABLE calculation_results (
    calculation_id  INTEGER NOT NULL REFERENCES calculations(id) ON DELETE CASCADE,
    store_id        INTEGER NOT NULL REFERENCES stores(id),
    total           NUMERIC(10,2) NOT NULL,
    missing_count   INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (calculation_id, store_id)
);

CREATE TABLE scrape_runs (
    id           SERIAL PRIMARY KEY,
    store_id     INTEGER NOT NULL REFERENCES stores(id),
    started_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    finished_at  TIMESTAMPTZ,
    status       VARCHAR(10) NOT NULL DEFAULT 'running' CHECK (status IN ('running','ok','partial','failed')),
    items_seen   INTEGER NOT NULL DEFAULT 0,
    items_new    INTEGER NOT NULL DEFAULT 0,
    prices_changed INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE scrape_errors (
    id          SERIAL PRIMARY KEY,
    run_id      INTEGER NOT NULL REFERENCES scrape_runs(id) ON DELETE CASCADE,
    url         VARCHAR(500),
    message     TEXT NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS schema_migrations (
    name        VARCHAR(100) PRIMARY KEY,
    applied_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
