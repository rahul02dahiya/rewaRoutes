import { Stack, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import dummyData from '../src/data/dummyData.json';
import { getDB } from '../src/services/db';

export default function DevTools() {
    const [loading, setLoading] = useState(false);
    const [logs, setLogs] = useState<string[]>([]);
    const router = useRouter();

    const addLog = (msg: string) => setLogs(prev => [...prev, msg]);

    const importData = async () => {
        setLoading(true);
        setLogs(['Starting import...']);
        try {
            const db = await getDB();

            addLog(`Starting transaction...`);
            // We wrap everything in a try/catch block that handles the transaction

            // Use execAsync for transaction control if available, or just run sequentially. 
            // Expo SQLite latest uses database.withTransactionAsync typically, but manual BEGIN works too via execAsync.

            await db.execAsync('BEGIN TRANSACTION;');

            // 1. Import Customers
            addLog(`Importing ${dummyData.customers.length} customers...`);
            const customerMap = new Map(); // oldId -> newId

            // dummyData.customers is an array. We assume original IDs were indices + 1
            for (let i = 0; i < dummyData.customers.length; i++) {
                const c = dummyData.customers[i];
                const oldId = i + 1; // Assuming generator used 1-based IDs

                const result = await db.runAsync(
                    `INSERT INTO customers (name, mobile, address, frequency, quantity, price, is_active) VALUES (?, ?, ?, ?, ?, ?, ?)`,
                    [c.name, c.mobile, c.address, c.frequency, c.quantity, c.price, c.is_active]
                );

                customerMap.set(oldId, result.lastInsertRowId);
            }

            addLog(`Customers imported. Mapping and importing deliveries...`);

            // 2. Import Deliveries
            let deliveryCount = 0;
            for (const d of dummyData.deliveries) {
                const newCustomerId = customerMap.get(d.customer_id);
                if (newCustomerId) {
                    await db.runAsync(
                        `INSERT INTO deliveries (customer_id, delivery_date, quantity) VALUES (?, ?, ?)`,
                        [newCustomerId, d.delivery_date, d.quantity]
                    );
                    deliveryCount++;
                }
            }

            addLog(`Imported ${deliveryCount} deliveries.`);

            await db.execAsync('COMMIT;');
            addLog('Import complete! Transaction committed.');
            Alert.alert("Success", "Dummy data imported successfully");
        } catch (e: any) {
            addLog(`Error: ${e.message}`);
            console.error(e);
            try {
                const db = await getDB();
                await db.execAsync('ROLLBACK;');
                addLog('Rolled back transaction.');
            } catch (rollbackError) {
                console.error("Rollback failed", rollbackError);
            }
            Alert.alert("Error", "Failed to import data");
        } finally {
            setLoading(false);
        }
    };

    const clearData = async () => {
        setLoading(true);
        try {
            const db = await getDB();
            await db.execAsync('DELETE FROM deliveries; DELETE FROM customers; DELETE FROM sqlite_sequence WHERE name="customers" OR name="deliveries";');
            addLog('Data cleared and sequences reset.');
            Alert.alert("Success", "All data cleared");
        } catch (e: any) {
            addLog(`Error clearing data: ${e.message}`);
        } finally {
            setLoading(false);
        }
    }

    return (
        <View style={{ flex: 1, backgroundColor: '#f3f4f6' }}>
            <Stack.Screen options={{ title: 'Dev Tools', headerStyle: { backgroundColor: '#333' }, headerTintColor: '#fff' }} />

            <ScrollView contentContainerStyle={{ padding: 20 }}>
                <Text style={{ fontSize: 24, fontWeight: 'bold', marginBottom: 20, color: '#333' }}>Developer Tools</Text>

                <View style={{ gap: 16 }}>
                    <TouchableOpacity
                        onPress={importData}
                        disabled={loading}
                        style={{ backgroundColor: '#0066FF', padding: 16, borderRadius: 12, alignItems: 'center', shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 4, elevation: 3 }}
                    >
                        {loading ? <ActivityIndicator color="#fff" /> : <Text style={{ color: 'white', fontWeight: 'bold', fontSize: 16 }}>Import Dummy Data</Text>}
                    </TouchableOpacity>

                    <TouchableOpacity
                        onPress={clearData}
                        disabled={loading}
                        style={{ backgroundColor: '#FF3B30', padding: 16, borderRadius: 12, alignItems: 'center', shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 4, elevation: 3 }}
                    >
                        <Text style={{ color: 'white', fontWeight: 'bold', fontSize: 16 }}>Clear Database</Text>
                    </TouchableOpacity>
                </View>

                <Text style={{ fontSize: 18, fontWeight: 'bold', marginTop: 30, marginBottom: 10, color: '#333' }}>Logs:</Text>
                <View style={{ backgroundColor: 'white', padding: 12, borderRadius: 8, height: 300, borderWidth: 1, borderColor: '#ddd' }}>
                    <ScrollView>
                        {logs.length === 0 ? <Text style={{ color: '#999' }}>No logs yet...</Text> : logs.map((log, index) => (
                            <Text key={index} style={{ fontFamily: 'monospace', marginBottom: 5, fontSize: 12 }}>{log}</Text>
                        ))}
                    </ScrollView>
                </View>
            </ScrollView>
        </View>
    );
}
