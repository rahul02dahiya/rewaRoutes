ALTER TABLE entries ADD COLUMN corrects_id TEXT REFERENCES entries(id);
DROP TRIGGER command_active;
CREATE TRIGGER command_active BEFORE INSERT ON sync_changes
BEGIN
  SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM users WHERE id=NEW.actor AND
    (state='active' OR (NEW.kind='registration.created' AND state='pending' AND role='customer')))
      THEN RAISE(ABORT,'forbidden') END;
  SELECT CASE WHEN NEW.kind NOT IN ('registration.approve','registration.reject','customer.rate','customer.schedule',
    'order.extra','order.accept','order.reject','order.cancel','order.assign','order.bulk_assign','order.deliver',
    'entry.return','entry.payment','entry.void','entry.correct_delivery','entry.correct_return','entry.correct_payment',
    'registration.created','order.generated')
      THEN RAISE(ABORT,'invalid_command') END;
END;
CREATE TRIGGER ledger_correction AFTER INSERT ON sync_changes
WHEN NEW.kind IN ('entry.void','entry.correct_delivery','entry.correct_return','entry.correct_payment')
BEGIN
  SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM users WHERE id=NEW.actor AND role='owner')
    THEN RAISE(ABORT,'forbidden') END;
  UPDATE entries SET voided_at=CURRENT_TIMESTAMP,correction_reason=json_extract(NEW.payload,'$.reason'),version=version+1
    WHERE id=json_extract(NEW.payload,'$.id') AND version=json_extract(NEW.payload,'$.version') AND voided_at IS NULL
      AND (NEW.kind='entry.void' OR NEW.kind='entry.correct_'||kind);
  SELECT CASE WHEN changes()!=1 THEN RAISE(ABORT,'conflict') END;
  -- Corrected delivery keeps the original rate and day. Void old row, preserve
  -- reason, replace with new immutable record pointing back to its source.
  INSERT INTO entries(id,customer_id,order_id,day,kind,qty,returned,rate_paise,amount_paise,payment_mode,recorded_by,corrects_id)
    SELECT NEW.op_id,e.customer_id,e.order_id,e.day,e.kind,
      CASE e.kind WHEN 'delivery' THEN json_extract(NEW.payload,'$.qty') ELSE 0 END,
      CASE e.kind WHEN 'payment' THEN 0 ELSE json_extract(NEW.payload,'$.returned') END,
      e.rate_paise,
      CASE e.kind WHEN 'delivery' THEN json_extract(NEW.payload,'$.qty')*e.rate_paise
        WHEN 'payment' THEN json_extract(NEW.payload,'$.amountPaise') ELSE 0 END,
      CASE e.kind WHEN 'payment' THEN json_extract(NEW.payload,'$.mode') ELSE NULL END,
      NEW.actor,e.id
      FROM entries e WHERE e.id=json_extract(NEW.payload,'$.id') AND NEW.kind!='entry.void';
  -- Voiding a delivery means its fulfilled state was wrong. Keep the order's
  -- historical row as cancelled, do not allow it to be silently regenerated.
  UPDATE orders SET status='cancelled',version=version+1,updated_at=CURRENT_TIMESTAMP
    WHERE NEW.kind='entry.void' AND status='delivered' AND id=(
      SELECT order_id FROM entries WHERE id=json_extract(NEW.payload,'$.id') AND kind='delivery');
  SELECT CASE WHEN NEW.kind='entry.void' AND (SELECT kind FROM entries WHERE id=json_extract(NEW.payload,'$.id'))='delivery' AND changes()!=1
    THEN RAISE(ABORT,'conflict') END;
  -- A void cannot create negative holdings later in the customer's history.
  SELECT CASE WHEN EXISTS(
    SELECT 1 FROM entries old JOIN entries e ON e.customer_id=old.customer_id AND e.day>=old.day
    JOIN customers c ON c.id=e.customer_id WHERE old.id=json_extract(NEW.payload,'$.id')
      AND c.opening_held+(SELECT COALESCE(SUM(qty-returned),0) FROM entries WHERE customer_id=c.id AND day<=e.day AND voided_at IS NULL)<0
  ) THEN RAISE(ABORT,'too_many_returns') END;
  INSERT INTO notification_outbox(recipient,event_key,type,reference_id)
    SELECT c.user_id,NEW.op_id||':'||c.user_id,'entry.corrected',c.id
    FROM entries e JOIN customers c ON c.id=e.customer_id
    WHERE e.id=json_extract(NEW.payload,'$.id') AND c.user_id IS NOT NULL;
END;

-- Per-device delivery state avoids resending every successful target when one
-- token fails. FCM is at-least-once; Android notification tags deduplicate display.
CREATE TABLE notification_targets (
  event_id INTEGER NOT NULL REFERENCES notification_outbox(id),
  device_id TEXT NOT NULL, token TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','sent','failed')),
  attempts INTEGER NOT NULL DEFAULT 0, next_at INTEGER NOT NULL DEFAULT 0, lease_until INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(event_id,device_id,token)
);
CREATE INDEX notification_targets_pending ON notification_targets(status,next_at,lease_until);
