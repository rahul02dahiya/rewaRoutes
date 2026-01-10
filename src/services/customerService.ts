import { Customer } from '../store/slices/customerSlice';
import { getDB } from './db';

export const addCustomer = async (customer: Omit<Customer, 'id' | 'is_active'>): Promise<number> => {
    const db = await getDB();
    const result = await db.runAsync(
        'INSERT INTO customers (name, mobile, address, frequency, quantity, price, custom_days, start_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [
            customer.name,
            customer.mobile,
            customer.address || '',
            customer.frequency,
            customer.quantity,
            customer.price,
            customer.custom_days || null,
            customer.start_date || null
        ]
    );
    return result.lastInsertRowId;
};

export const updateCustomer = async (customer: Customer): Promise<void> => {
    const db = await getDB();
    await db.runAsync(
        'UPDATE customers SET name = ?, mobile = ?, address = ?, frequency = ?, quantity = ?, price = ?, custom_days = ? WHERE id = ?',
        [
            customer.name,
            customer.mobile,
            customer.address || '',
            customer.frequency,
            customer.quantity,
            customer.price || 0,
            customer.custom_days || null,
            customer.id
        ]
    );
};

export const getCustomers = async (): Promise<Customer[]> => {
    const db = await getDB();
    // Retrieve only active customers
    const rows = await db.getAllAsync<Customer>('SELECT * FROM customers WHERE is_active = 1 ORDER BY name ASC');
    return rows;
};

export const softDeleteCustomer = async (id: number): Promise<void> => {
    const db = await getDB();
    await db.runAsync('UPDATE customers SET is_active = 0 WHERE id = ?', [id]);
};
