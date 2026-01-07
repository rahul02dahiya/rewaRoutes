import { Customer } from '../store/slices/customerSlice';
import { getDB } from './db';

export const addCustomer = async (customer: Omit<Customer, 'id' | 'is_active'>): Promise<number> => {
    const db = await getDB();
    const result = await db.runAsync(
        'INSERT INTO customers (name, mobile, address, frequency, quantity) VALUES (?, ?, ?, ?, ?)',
        [customer.name, customer.mobile, customer.address || '', customer.frequency, customer.quantity]
    );
    return result.lastInsertRowId;
};

export const getCustomers = async (): Promise<Customer[]> => {
    const db = await getDB();
    // Filter by is_active = 1
    const rows = await db.getAllAsync<Customer>('SELECT * FROM customers WHERE is_active = 1 ORDER BY name ASC');
    return rows;
};

export const softDeleteCustomer = async (id: number): Promise<void> => {
    const db = await getDB();
    await db.runAsync('UPDATE customers SET is_active = 0 WHERE id = ?', [id]);
};
