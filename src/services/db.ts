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
      is_active INTEGER DEFAULT 1, -- 0 = deleted, 1 = active
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS deliveries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER NOT NULL,
      delivery_date TEXT NOT NULL, -- YYYY-MM-DD
      quantity INTEGER NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (customer_id) REFERENCES customers (id)
    );

    -- Index for fast lookup of today's deliveries for a customer
    CREATE INDEX IF NOT EXISTS idx_deliveries_customer_date ON deliveries (customer_id, delivery_date);
  `);

    console.log('Database initialized successfully');
};
