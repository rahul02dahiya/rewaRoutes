import { getDB } from './db';

export interface Delivery {
    id: number;
    customer_id: number;
    delivery_date: string; // YYYY-MM-DD
    quantity: number;
    returned_quantity?: number;
    payment_status?: 'unpaid' | 'paid';
}

export const addDelivery = async (delivery: Omit<Delivery, 'id'>): Promise<number> => {
    const db = await getDB();

    // Prevent duplicate deliveries for the same day
    const existing = await db.getFirstAsync(
        'SELECT id FROM deliveries WHERE customer_id = ? AND delivery_date = ?',
        [delivery.customer_id, delivery.delivery_date]
    );

    if (existing) {
        throw new Error('Delivery already recorded for this customer on this date.');
    }

    const result = await db.runAsync(
        'INSERT INTO deliveries (customer_id, delivery_date, quantity, returned_quantity, payment_status) VALUES (?, ?, ?, ?, ?)',
        [delivery.customer_id, delivery.delivery_date, delivery.quantity, delivery.returned_quantity || 0, delivery.payment_status || 'unpaid']
    );
    return result.lastInsertRowId;
};

export const updateDelivery = async (id: number, quantity: number, returned_quantity: number, payment_status: 'unpaid' | 'paid'): Promise<void> => {
    const db = await getDB();
    await db.runAsync(
        'UPDATE deliveries SET quantity = ?, returned_quantity = ?, payment_status = ? WHERE id = ?',
        [quantity, returned_quantity, payment_status, id]
    );
};

export const deleteDelivery = async (id: number): Promise<void> => {
    const db = await getDB();
    await db.runAsync('DELETE FROM deliveries WHERE id = ?', [id]);
};

export const getDeliveriesForDate = async (date: string): Promise<Delivery[]> => {
    const db = await getDB();
    const rows = await db.getAllAsync<Delivery>(
        'SELECT * FROM deliveries WHERE delivery_date = ?',
        [date]
    );
    return rows;
};

export const getDeliveryHistory = async (customerId: number, limit: number = 20): Promise<Delivery[]> => {
    const db = await getDB();
    const rows = await db.getAllAsync<Delivery>(
        'SELECT * FROM deliveries WHERE customer_id = ? ORDER BY delivery_date DESC LIMIT ?',
        [customerId, limit]
    );
    return rows;
};

export interface MonthlyStats {
    totalDeliveries: number;
    totalQuantity: number;
}

export const getMonthlyStats = async (customerId: number, month: number, year: number): Promise<MonthlyStats> => {
    const db = await getDB();
    // Filter by month (01-12) and year
    const monthStr = month.toString().padStart(2, '0');

    const result = await db.getFirstAsync<{ total_count: number, total_qty: number }>(
        `SELECT COUNT(id) as total_count, SUM(quantity) as total_qty 
         FROM deliveries 
     WHERE customer_id = ? AND strftime('%m', delivery_date) = ? AND strftime('%Y', delivery_date) = ?`,
        [customerId, monthStr, year.toString()]
    );

    return {
        totalDeliveries: result?.total_count || 0,
        totalQuantity: result?.total_qty || 0
    };
};

export const getDeliveriesInRange = async (customerId: number, startDate: string, endDate: string): Promise<Delivery[]> => {
    const db = await getDB();
    const rows = await db.getAllAsync<Delivery>(
        'SELECT * FROM deliveries WHERE customer_id = ? AND delivery_date >= ? AND delivery_date <= ? ORDER BY delivery_date DESC',
        [customerId, startDate, endDate]
    );
    return rows;
};

export const getStatsInRange = async (customerId: number, startDate: string, endDate: string): Promise<MonthlyStats> => {
    const db = await getDB();
    const result = await db.getFirstAsync<{ total_count: number, total_qty: number }>(
        'SELECT COUNT(id) as total_count, SUM(quantity) as total_qty FROM deliveries WHERE customer_id = ? AND delivery_date >= ? AND delivery_date <= ?',
        [customerId, startDate, endDate]
    );

    return {
        totalDeliveries: result?.total_count || 0,
        totalQuantity: result?.total_qty || 0
    };
};
