PRAGMA foreign_keys = ON;

CREATE TABLE users (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, mobile TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('owner','driver','customer')),
  state TEXT NOT NULL CHECK(state IN ('pending','active','disabled')),
  version INTEGER NOT NULL DEFAULT 1 CHECK(version > 0),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK(role = 'customer' OR state != 'pending')
);
CREATE TABLE customers (
  id TEXT PRIMARY KEY, user_id TEXT UNIQUE REFERENCES users(id),
  name TEXT NOT NULL, mobile TEXT, address TEXT NOT NULL,
  rate_paise INTEGER NOT NULL DEFAULT 4000 CHECK(rate_paise BETWEEN 0 AND 10000000),
  default_qty INTEGER NOT NULL DEFAULT 1 CHECK(default_qty BETWEEN 1 AND 1000),
  opening_held INTEGER NOT NULL DEFAULT 0 CHECK(opening_held BETWEEN 0 AND 10000),
  active INTEGER NOT NULL DEFAULT 0 CHECK(active IN (0,1)),
  frequency TEXT NOT NULL DEFAULT 'none' CHECK(frequency IN ('none','daily','alternate','weekly','custom')),
  start_day TEXT, weekdays INTEGER NOT NULL DEFAULT 0 CHECK(weekdays BETWEEN 0 AND 127),
  version INTEGER NOT NULL DEFAULT 1 CHECK(version > 0),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX customers_active ON customers(active,name);
CREATE INDEX customers_mobile ON customers(mobile);
CREATE TABLE orders (
  id TEXT PRIMARY KEY, customer_id TEXT NOT NULL REFERENCES customers(id),
  day TEXT NOT NULL, qty INTEGER NOT NULL CHECK(qty BETWEEN 1 AND 1000),
  type TEXT NOT NULL CHECK(type IN ('recurring','emergency')),
  status TEXT NOT NULL CHECK(status IN ('pending','confirmed','assigned','delivered','cancelled','rejected')),
  assigned_driver_id TEXT REFERENCES users(id),
  created_by TEXT NOT NULL REFERENCES users(id), confirmed_by TEXT REFERENCES users(id), delivered_by TEXT REFERENCES users(id),
  version INTEGER NOT NULL DEFAULT 1 CHECK(version > 0),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX recurring_per_day ON orders(customer_id,day) WHERE type='recurring';
CREATE INDEX orders_day ON orders(day,status);
CREATE INDEX orders_driver ON orders(assigned_driver_id,day,status);
CREATE INDEX orders_customer ON orders(customer_id,day);
CREATE TABLE entries (
  id TEXT PRIMARY KEY, customer_id TEXT NOT NULL REFERENCES customers(id),
  order_id TEXT REFERENCES orders(id), day TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('delivery','return','payment')),
  qty INTEGER NOT NULL DEFAULT 0 CHECK(qty >= 0), returned INTEGER NOT NULL DEFAULT 0 CHECK(returned >= 0),
  rate_paise INTEGER NOT NULL DEFAULT 0 CHECK(rate_paise >= 0),
  amount_paise INTEGER NOT NULL DEFAULT 0 CHECK(amount_paise >= 0),
  payment_mode TEXT CHECK(payment_mode IN ('cash','upi')),
  recorded_by TEXT NOT NULL REFERENCES users(id),
  voided_at TEXT, correction_reason TEXT,
  version INTEGER NOT NULL DEFAULT 1 CHECK(version > 0),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK(
    (kind='delivery' AND order_id IS NOT NULL AND qty>0 AND amount_paise=qty*rate_paise AND payment_mode IS NULL)
    OR (kind='return' AND qty=0 AND returned>0 AND amount_paise=0 AND payment_mode IS NULL)
    OR (kind='payment' AND order_id IS NULL AND qty=0 AND returned=0 AND amount_paise>0 AND payment_mode IS NOT NULL)
  )
);
CREATE UNIQUE INDEX fulfillment_per_order ON entries(order_id) WHERE kind='delivery' AND voided_at IS NULL;
CREATE INDEX entries_customer_day ON entries(customer_id,day);
CREATE TABLE sessions (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id),
  refresh_hash TEXT NOT NULL UNIQUE, expires_at INTEGER NOT NULL, revoked_at INTEGER,
  device TEXT NOT NULL, family TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX sessions_user ON sessions(user_id);
CREATE TABLE auth_limits (
  key TEXT NOT NULL, bucket INTEGER NOT NULL, attempts INTEGER NOT NULL CHECK(attempts>0),
  PRIMARY KEY(key,bucket)
);
CREATE TABLE device_tokens (
  user_id TEXT NOT NULL REFERENCES users(id), device_id TEXT PRIMARY KEY,
  token TEXT NOT NULL UNIQUE, active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
-- Each command receipt is also a monotonic sync cursor. It is private to the server.
-- Atomic INSERT triggers enforce scope and version checks; a failed guard raises
-- ABORT, rolling back the receipt and ALL associated writes (including ledger/outbox).
CREATE TABLE sync_changes (
  seq INTEGER PRIMARY KEY AUTOINCREMENT, op_id TEXT NOT NULL UNIQUE,
  actor TEXT NOT NULL REFERENCES users(id), kind TEXT NOT NULL, payload TEXT NOT NULL CHECK(json_valid(payload)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE notification_outbox (
  id INTEGER PRIMARY KEY AUTOINCREMENT, recipient TEXT NOT NULL REFERENCES users(id),
  event_key TEXT NOT NULL UNIQUE, type TEXT NOT NULL, reference_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','sent','failed')),
  attempts INTEGER NOT NULL DEFAULT 0, next_attempt_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  sent_at TEXT
);
CREATE INDEX notification_pending ON notification_outbox(status,next_attempt_at);

CREATE TRIGGER command_active BEFORE INSERT ON sync_changes
BEGIN
  SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM users WHERE id=NEW.actor AND (state='active' OR (NEW.kind='registration.created' AND state='pending' AND role='customer')))
      THEN RAISE(ABORT,'forbidden') END;
  SELECT CASE WHEN NEW.kind NOT IN ('registration.approve','registration.reject','customer.rate','customer.schedule',
    'order.extra','order.accept','order.reject','order.cancel','order.assign','order.deliver','entry.return','entry.payment','registration.created','order.generated')
      THEN RAISE(ABORT,'invalid_command') END;
END;

CREATE TRIGGER registration_command AFTER INSERT ON sync_changes
WHEN NEW.kind IN ('registration.approve','registration.reject')
BEGIN
  SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM users WHERE id=NEW.actor AND role='owner')
    THEN RAISE(ABORT,'forbidden') END;
  UPDATE users SET state=CASE NEW.kind WHEN 'registration.approve' THEN 'active' ELSE 'disabled' END,
    version=version+1,updated_at=CURRENT_TIMESTAMP
    WHERE id=json_extract(NEW.payload,'$.id') AND role='customer' AND state='pending'
      AND version=json_extract(NEW.payload,'$.version');
  SELECT CASE WHEN changes()!=1 THEN RAISE(ABORT,'conflict') END;
  UPDATE customers SET active=CASE NEW.kind WHEN 'registration.approve' THEN 1 ELSE 0 END,
    version=version+1,updated_at=CURRENT_TIMESTAMP WHERE user_id=json_extract(NEW.payload,'$.id');
  SELECT CASE WHEN changes()!=1 THEN RAISE(ABORT,'conflict') END;
  INSERT INTO notification_outbox(recipient,event_key,type,reference_id)
    VALUES(json_extract(NEW.payload,'$.id'),NEW.op_id,NEW.kind,json_extract(NEW.payload,'$.id'));
END;

CREATE TRIGGER customer_command AFTER INSERT ON sync_changes
WHEN NEW.kind IN ('customer.rate','customer.schedule')
BEGIN
  UPDATE customers SET
    rate_paise=CASE WHEN NEW.kind='customer.rate' THEN json_extract(NEW.payload,'$.ratePaise') ELSE rate_paise END,
    default_qty=CASE WHEN NEW.kind='customer.schedule' THEN json_extract(NEW.payload,'$.qty') ELSE default_qty END,
    frequency=CASE WHEN NEW.kind='customer.schedule' THEN json_extract(NEW.payload,'$.frequency') ELSE frequency END,
    start_day=CASE WHEN NEW.kind='customer.schedule' THEN json_extract(NEW.payload,'$.startDay') ELSE start_day END,
    weekdays=CASE WHEN NEW.kind='customer.schedule' THEN json_extract(NEW.payload,'$.weekdays') ELSE weekdays END,
    version=version+1,updated_at=CURRENT_TIMESTAMP
  WHERE id=json_extract(NEW.payload,'$.id') AND active=1 AND version=json_extract(NEW.payload,'$.version')
    AND EXISTS(SELECT 1 FROM users u WHERE u.id=NEW.actor AND
      (u.role='owner' OR (NEW.kind='customer.schedule' AND u.role='customer' AND customers.user_id=u.id)));
  SELECT CASE WHEN changes()!=1 THEN RAISE(ABORT,'conflict') END;
END;

CREATE TRIGGER order_extra AFTER INSERT ON sync_changes
WHEN NEW.kind='order.extra'
BEGIN
  INSERT INTO orders(id,customer_id,day,qty,type,status,created_by)
    SELECT NEW.op_id,c.id,json_extract(NEW.payload,'$.day'),json_extract(NEW.payload,'$.qty'),'emergency','pending',NEW.actor
    FROM customers c JOIN users u ON u.id=NEW.actor
    WHERE c.id=json_extract(NEW.payload,'$.customerId') AND c.active=1
      AND (u.role='owner' OR (u.role='customer' AND c.user_id=u.id));
  SELECT CASE WHEN changes()!=1 THEN RAISE(ABORT,'conflict') END;
  INSERT INTO notification_outbox(recipient,event_key,type,reference_id)
    SELECT id,NEW.op_id||':'||id,NEW.kind,NEW.op_id FROM users WHERE role='owner' AND state='active';
END;

CREATE TRIGGER order_transition AFTER INSERT ON sync_changes
WHEN NEW.kind IN ('order.accept','order.reject','order.cancel','order.assign')
BEGIN
  UPDATE orders SET
    status=CASE NEW.kind WHEN 'order.accept' THEN 'confirmed' WHEN 'order.reject' THEN 'rejected'
      WHEN 'order.cancel' THEN 'cancelled' ELSE 'assigned' END,
    confirmed_by=CASE NEW.kind WHEN 'order.accept' THEN NEW.actor ELSE confirmed_by END,
    assigned_driver_id=CASE NEW.kind WHEN 'order.assign' THEN json_extract(NEW.payload,'$.driverId') ELSE assigned_driver_id END,
    version=version+1,updated_at=CURRENT_TIMESTAMP
  WHERE id=json_extract(NEW.payload,'$.id') AND version=json_extract(NEW.payload,'$.version')
    AND EXISTS(SELECT 1 FROM users u JOIN customers c ON c.id=orders.customer_id WHERE u.id=NEW.actor AND
      ((NEW.kind IN ('order.accept','order.reject') AND u.role='owner' AND orders.status='pending')
      OR (NEW.kind='order.cancel' AND orders.status IN ('pending','confirmed','assigned')
        AND (u.role='owner' OR (u.role='customer' AND c.user_id=u.id)))
      OR (NEW.kind='order.assign' AND u.role='owner' AND orders.status IN ('confirmed','assigned')
        AND EXISTS(SELECT 1 FROM users d WHERE d.id=json_extract(NEW.payload,'$.driverId') AND d.role='driver' AND d.state='active'))));
  SELECT CASE WHEN changes()!=1 THEN RAISE(ABORT,'conflict') END;
  INSERT INTO notification_outbox(recipient,event_key,type,reference_id)
    SELECT c.user_id,NEW.op_id||':'||c.user_id,NEW.kind,o.id FROM orders o JOIN customers c ON c.id=o.customer_id
    WHERE o.id=json_extract(NEW.payload,'$.id') AND c.user_id IS NOT NULL;
  INSERT INTO notification_outbox(recipient,event_key,type,reference_id)
    SELECT assigned_driver_id,NEW.op_id||':'||assigned_driver_id,NEW.kind,id FROM orders
    WHERE id=json_extract(NEW.payload,'$.id') AND assigned_driver_id IS NOT NULL AND NEW.kind IN ('order.assign','order.cancel');
END;

CREATE TRIGGER order_deliver AFTER INSERT ON sync_changes
WHEN NEW.kind='order.deliver'
BEGIN
  UPDATE orders SET status='delivered',delivered_by=NEW.actor,version=version+1,updated_at=CURRENT_TIMESTAMP
    WHERE id=json_extract(NEW.payload,'$.id') AND version=json_extract(NEW.payload,'$.version')
      AND status IN ('confirmed','assigned') AND day<=date('now','+5 hours','+30 minutes')
      AND EXISTS(SELECT 1 FROM users u JOIN customers c ON c.id=orders.customer_id WHERE u.id=NEW.actor AND c.active=1
        AND (u.role='owner' OR (u.role='driver' AND orders.assigned_driver_id=u.id AND orders.status='assigned')));
  SELECT CASE WHEN changes()!=1 THEN RAISE(ABORT,'conflict') END;
  INSERT INTO entries(id,customer_id,order_id,day,kind,qty,returned,rate_paise,amount_paise,recorded_by)
    SELECT NEW.op_id,o.customer_id,o.id,o.day,'delivery',o.qty,json_extract(NEW.payload,'$.returned'),
      c.rate_paise,o.qty*c.rate_paise,NEW.actor FROM orders o JOIN customers c ON c.id=o.customer_id
    WHERE o.id=json_extract(NEW.payload,'$.id');
  INSERT INTO notification_outbox(recipient,event_key,type,reference_id)
    SELECT c.user_id,NEW.op_id||':'||c.user_id,NEW.kind,o.id FROM orders o JOIN customers c ON c.id=o.customer_id
    WHERE o.id=json_extract(NEW.payload,'$.id') AND c.user_id IS NOT NULL;
END;

CREATE TRIGGER entry_command AFTER INSERT ON sync_changes
WHEN NEW.kind IN ('entry.payment','entry.return')
BEGIN
  INSERT INTO entries(id,customer_id,day,kind,qty,returned,amount_paise,payment_mode,recorded_by)
    SELECT NEW.op_id,c.id,json_extract(NEW.payload,'$.day'),CASE NEW.kind WHEN 'entry.payment' THEN 'payment' ELSE 'return' END,
      0,CASE NEW.kind WHEN 'entry.return' THEN json_extract(NEW.payload,'$.returned') ELSE 0 END,
      CASE NEW.kind WHEN 'entry.payment' THEN json_extract(NEW.payload,'$.amountPaise') ELSE 0 END,
      CASE NEW.kind WHEN 'entry.payment' THEN json_extract(NEW.payload,'$.mode') ELSE NULL END,NEW.actor
    FROM customers c JOIN users u ON u.id=NEW.actor WHERE c.id=json_extract(NEW.payload,'$.customerId')
      AND c.active=1 AND json_extract(NEW.payload,'$.day')<=date('now','+5 hours','+30 minutes')
      AND (u.role='owner' OR (NEW.kind='entry.return' AND u.role='driver' AND EXISTS(
        SELECT 1 FROM orders o WHERE o.customer_id=c.id AND o.day=json_extract(NEW.payload,'$.day')
          AND o.status IN ('assigned','delivered') AND o.assigned_driver_id=u.id)));
  SELECT CASE WHEN changes()!=1 THEN RAISE(ABORT,'conflict') END;
END;

-- Reject any transaction that makes holdings negative at end of any affected
-- business day (including later recorded days for a backdated return).
CREATE TRIGGER held_nonnegative AFTER INSERT ON entries
WHEN NEW.kind IN ('delivery','return')
BEGIN
  SELECT CASE WHEN EXISTS(
    SELECT 1 FROM entries e WHERE e.customer_id=NEW.customer_id AND e.day>=NEW.day
      AND (SELECT opening_held FROM customers WHERE id=NEW.customer_id)
        +(SELECT COALESCE(SUM(qty-returned),0) FROM entries WHERE customer_id=NEW.customer_id AND day<=e.day AND voided_at IS NULL)<0
  ) THEN RAISE(ABORT,'too_many_returns') END;
END;

CREATE TRIGGER registration_notification AFTER INSERT ON sync_changes
WHEN NEW.kind='registration.created'
BEGIN
  INSERT INTO notification_outbox(recipient,event_key,type,reference_id)
    SELECT id,NEW.op_id||':'||id,NEW.kind,NEW.actor FROM users WHERE role='owner' AND state='active';
END;
CREATE TRIGGER recurring_change AFTER INSERT ON orders
WHEN NEW.type='recurring'
BEGIN
  INSERT INTO sync_changes(op_id,actor,kind,payload)
    VALUES('generated:'||NEW.id,NEW.created_by,'order.generated',json_object('id',NEW.id));
END;
