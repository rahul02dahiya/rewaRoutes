import * as SQLite from 'expo-sqlite';

let db: SQLite.SQLiteDatabase | null = null;

export const getDB = async () => {
  if (db) {
    return db;
  }
  // Open database - asynchronous in newer expo-sqlite versions
  db = await SQLite.openDatabaseAsync('rewaRoutes.db');
  return db;
};

export const initDB = async () => {
  const database = await getDB();

  // Enable WAL mode and create tables
  await database.execAsync(`
    PRAGMA journal_mode = WAL;
    
    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      mobile TEXT NOT NULL,
      address TEXT,
      frequency TEXT DEFAULT 'Daily', -- Daily, Weekly, Custom
      quantity INTEGER DEFAULT 1,
      price INTEGER DEFAULT 0, -- NEW: Price per delivery
      is_active INTEGER DEFAULT 1, -- 0 = deleted, 1 = active
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS deliveries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER NOT NULL,
      delivery_date TEXT NOT NULL, -- YYYY-MM-DD
      quantity INTEGER NOT NULL,
      returned_quantity INTEGER DEFAULT 0, -- NEW: Returned empty campers
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (customer_id) REFERENCES customers (id)
    );

    -- Index for fast lookup of today's deliveries for a customer
    CREATE INDEX IF NOT EXISTS idx_deliveries_customer_date ON deliveries (customer_id, delivery_date);
  `);

  // Migration: Add price column to existing table if missing
  try {
    await database.execAsync('ALTER TABLE customers ADD COLUMN price INTEGER DEFAULT 0;');
  } catch (e) {
    // Ignore error if column already exists
  }

  try {
    await database.execAsync('ALTER TABLE customers ADD COLUMN custom_days TEXT;');
  } catch (e) {
    // Ignore
  }

  try {
    await database.execAsync('ALTER TABLE customers ADD COLUMN start_date TEXT;');
  } catch (e) {
    // Ignore
  }

  try {
    await database.execAsync('ALTER TABLE deliveries ADD COLUMN returned_quantity INTEGER DEFAULT 0;');
  } catch (e) {
    // Ignore if column exists
  }

  try {
    await database.execAsync("ALTER TABLE deliveries ADD COLUMN payment_status TEXT DEFAULT 'unpaid';");
  } catch (e) {
    // Ignore if column exists
  }

  // Migration: Update 'pending' to 'unpaid'
  try {
    await database.execAsync("UPDATE deliveries SET payment_status = 'unpaid' WHERE payment_status = 'pending';");
  } catch (e) {
    console.log('Migration pending->unpaid failed or not needed', e);
  }

  // Initialize standard/seed data if environment requires
  await seedLargeData(database);

  console.log('Database initialized successfully');
};

const seedLargeData = async (db: SQLite.SQLiteDatabase) => {
  const result = await db.getFirstAsync<{ count: number }>('SELECT count(*) as count FROM customers');
  if (result && result.count >= 10) return; // Already seeded with significant data

  console.log('Seeding initial data (100 customers, ~5000 transactions)...');

  // 1. Insert 100 Customers
  const customers = [];
  const frequencies = ['Daily', 'Alternate', 'Weekly', 'Custom'];
  const addresses = ['Civil Lines', 'Main Market', 'Old City', 'Galaxy Apt', 'New Colony', 'Station Road', 'MG Road', 'Sector 4'];

  for (let i = 1; i <= 100; i++) {
    const name = `Customer ${i}`;
    const mobile = `9${Math.floor(Math.random() * 1000000000).toString().padStart(9, '0')}`;
    const address = `${Math.floor(Math.random() * 100)}, ${addresses[Math.floor(Math.random() * addresses.length)]}`;
    const freq = frequencies[Math.floor(Math.random() * frequencies.length)];
    const qty = Math.floor(Math.random() * 3) + 1; // 1 to 3
    const price = Math.floor(Math.random() * 30) + 30; // 30 to 60
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - Math.floor(Math.random() * 180)); // Joined in last 6 months

    customers.push(`('${name}', '${mobile}', '${address}', '${freq}', ${qty}, ${price}, '${startDate.toISOString().split('T')[0]}', 1)`);
  }

  // Bulk Insert Customers
  await db.execAsync(`INSERT INTO customers (name, mobile, address, frequency, quantity, price, start_date, is_active) VALUES ${customers.join(',')};`);


  // 2. Generate Transaction History
  // Simulate 70 days of history with randomized usage patterns
  const deliveries = [];
  const today = new Date();

  // Retrieve all customer IDs to associate deliveries correctly
  // (Assuming fresh seed where IDs 1-100 exist, but fetching is safer)
  // Let's assume 1-100 for simplicity or fetch IDs if safe. 
  // SAFEST: Fetch all IDs.
  const allCustomers = await db.getAllAsync<{ id: number, quantity: number }>('SELECT id, quantity FROM customers');

  for (let d = 70; d >= 0; d--) {
    const date = new Date(today);
    date.setDate(date.getDate() - d);
    const dateStr = date.toISOString().split('T')[0];

    for (const cust of allCustomers) {
      // 70% chance of delivery on any given day (simulating skipping/weekends/non-daily)
      if (Math.random() > 0.3) {
        const isPaid = Math.random() > 0.5 ? 'paid' : 'unpaid'; // 50-50 mixed
        const qty = cust.quantity; // mostly default quantity

        // Randomly return some
        // 80% full return, 10% partial, 10% none
        let returned = qty;
        const rand = Math.random();
        if (rand > 0.9) returned = 0;
        else if (rand > 0.8) returned = Math.max(0, qty - 1);

        deliveries.push(`(${cust.id}, '${dateStr}', ${qty}, ${returned}, '${isPaid}')`);
      }
    }
  }

  // Split into chunks of 500 to be safe with SQLite limits
  const chunkSize = 500;
  for (let i = 0; i < deliveries.length; i += chunkSize) {
    const chunk = deliveries.slice(i, i + chunkSize);
    await db.execAsync(`INSERT INTO deliveries (customer_id, delivery_date, quantity, returned_quantity, payment_status) VALUES ${chunk.join(',')};`);
  }

  console.log(`Seeded ${customers.length} customers and ${deliveries.length} deliveries.`);
};
