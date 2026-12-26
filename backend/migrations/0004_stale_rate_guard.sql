-- A cached delivery created before a negotiated rate change cannot silently
-- charge the newly changed rate. Invalidate open order versions; stale offline
-- fulfillment fails atomically and must be reviewed against the actual delivery.
CREATE TRIGGER rate_stale_orders AFTER UPDATE OF rate_paise ON customers
WHEN NEW.rate_paise!=OLD.rate_paise
BEGIN
  UPDATE orders SET version=version+1,updated_at=CURRENT_TIMESTAMP
    WHERE customer_id=NEW.id AND status IN ('pending','confirmed','assigned');
END;
