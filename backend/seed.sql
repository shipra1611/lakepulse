-- LakePulse demo seed data

CREATE TABLE IF NOT EXISTS orders (
    id          SERIAL PRIMARY KEY,
    customer_id INTEGER NOT NULL,
    product_id  INTEGER NOT NULL,
    amount      NUMERIC(10,2) NOT NULL,
    status      VARCHAR(20) NOT NULL DEFAULT 'pending',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS customers (
    id         SERIAL PRIMARY KEY,
    email      VARCHAR(255) UNIQUE NOT NULL,
    name       VARCHAR(255) NOT NULL,
    tier       VARCHAR(20) NOT NULL DEFAULT 'free',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS products (
    id          SERIAL PRIMARY KEY,
    sku         VARCHAR(50) UNIQUE NOT NULL,
    name        VARCHAR(255) NOT NULL,
    price       NUMERIC(10,2) NOT NULL,
    category    VARCHAR(100),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pipelines (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name       VARCHAR(255) NOT NULL,
    status     VARCHAR(20) NOT NULL DEFAULT 'stopped',
    config     JSONB NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pipeline_events (
    id          BIGSERIAL PRIMARY KEY,
    pipeline_id UUID REFERENCES pipelines(id),
    event_type  VARCHAR(50) NOT NULL,
    message     TEXT,
    metadata    JSONB DEFAULT '{}',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Seed demo rows
INSERT INTO customers (email, name, tier) VALUES
    ('alice@acme.com', 'Alice Chen', 'enterprise'),
    ('bob@startup.io', 'Bob Kumar', 'pro'),
    ('carol@corp.com', 'Carol Smith', 'free'),
    ('dave@techco.com', 'Dave Patel', 'pro')
ON CONFLICT DO NOTHING;

INSERT INTO products (sku, name, price, category) VALUES
    ('PROD-001', 'Data Pipeline Pro', 299.00, 'software'),
    ('PROD-002', 'Stream Connector', 149.00, 'software'),
    ('PROD-003', 'Iceberg Storage 1TB', 49.00, 'infrastructure'),
    ('PROD-004', 'Support Package', 999.00, 'service')
ON CONFLICT DO NOTHING;

INSERT INTO orders (customer_id, product_id, amount, status) 
SELECT 
    (random() * 3 + 1)::int,
    (random() * 3 + 1)::int,
    (random() * 500 + 10)::numeric(10,2),
    (ARRAY['pending','completed','processing','failed'])[floor(random()*4+1)]
FROM generate_series(1, 50);

INSERT INTO pipelines (name, status, config) VALUES
    ('orders_etl', 'running', '{"source":"orders","partition":"month","strategy":"identity"}'),
    ('users_sync', 'running', '{"source":"customers","partition":"tier","strategy":"identity"}'),
    ('products_mirror', 'stopped', '{"source":"products","partition":"category","strategy":"identity"}')
ON CONFLICT DO NOTHING;
