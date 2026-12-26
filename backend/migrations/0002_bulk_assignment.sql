DROP TRIGGER command_active;
CREATE TRIGGER command_active BEFORE INSERT ON sync_changes
BEGIN
  SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM users WHERE id=NEW.actor AND
    (state='active' OR (NEW.kind='registration.created' AND state='pending' AND role='customer')))
      THEN RAISE(ABORT,'forbidden') END;
  SELECT CASE WHEN NEW.kind NOT IN ('registration.approve','registration.reject','customer.rate','customer.schedule',
    'order.extra','order.accept','order.reject','order.cancel','order.assign','order.bulk_assign','order.deliver',
    'entry.return','entry.payment','registration.created','order.generated')
      THEN RAISE(ABORT,'invalid_command') END;
END;
CREATE TRIGGER bulk_assignment AFTER INSERT ON sync_changes
WHEN NEW.kind='order.bulk_assign'
BEGIN
  SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM users WHERE id=NEW.actor AND role='owner')
    OR NOT EXISTS(SELECT 1 FROM users WHERE id=json_extract(NEW.payload,'$.driverId') AND role='driver' AND state='active')
    THEN RAISE(ABORT,'forbidden') END;
  -- Former driver gets its own reassign notice, atomically rolled back if any target is stale.
  INSERT INTO notification_outbox(recipient,event_key,type,reference_id)
    SELECT o.assigned_driver_id,NEW.op_id||':old:'||o.id,'order.reassigned',o.id
    FROM orders o JOIN json_each(NEW.payload,'$.targets') t ON o.id=json_extract(t.value,'$.id')
    WHERE o.assigned_driver_id IS NOT NULL AND o.assigned_driver_id!=json_extract(NEW.payload,'$.driverId');
  UPDATE orders SET status='assigned',assigned_driver_id=json_extract(NEW.payload,'$.driverId'),
    version=version+1,updated_at=CURRENT_TIMESTAMP
    WHERE day=json_extract(NEW.payload,'$.day') AND status IN ('confirmed','assigned')
      AND EXISTS(SELECT 1 FROM json_each(NEW.payload,'$.targets') t
        WHERE orders.id=json_extract(t.value,'$.id') AND orders.version=json_extract(t.value,'$.version'));
  SELECT CASE WHEN changes()!=json_array_length(NEW.payload,'$.targets') THEN RAISE(ABORT,'conflict') END;
  INSERT INTO notification_outbox(recipient,event_key,type,reference_id)
    SELECT json_extract(NEW.payload,'$.driverId'),NEW.op_id||':new:'||o.id,'order.assign',o.id
    FROM orders o JOIN json_each(NEW.payload,'$.targets') t ON o.id=json_extract(t.value,'$.id');
END;
