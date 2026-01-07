import dayjs from 'dayjs';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, Text, View } from 'react-native';
import { useDispatch, useSelector } from 'react-redux';

import { ScreenLayout } from '../../src/components/ScreenLayout';
import { Button } from '../../src/components/ui/Button';
import { COLORS } from '../../src/constants/theme';
import * as CustomerService from '../../src/services/customerService';
import { Delivery, getDeliveryHistory, getMonthlyStats, MonthlyStats } from '../../src/services/deliveryService';
import { RootState } from '../../src/store';
import { removeCustomerFromState } from '../../src/store/slices/customerSlice';

export default function CustomerDetailScreen() {
    const { id } = useLocalSearchParams();
    const dispatch = useDispatch();
    const router = useRouter();
    const customerId = Number(id);

    const customer = useSelector((state: RootState) =>
        state.customers.customers.find(c => c.id === customerId)
    );

    const [history, setHistory] = useState<Delivery[]>([]);
    const [stats, setStats] = useState<MonthlyStats>({ totalDeliveries: 0, totalQuantity: 0 });
    const [loading, setLoading] = useState(true);
    const [deleting, setDeleting] = useState(false);

    useEffect(() => {
        if (customerId) {
            loadData();
        }
    }, [customerId]);

    const loadData = async () => {
        try {
            setLoading(true);
            const [fetchedHistory, fetchedStats] = await Promise.all([
                getDeliveryHistory(customerId),
                getMonthlyStats(customerId, dayjs().month() + 1, dayjs().year())
            ]);
            setHistory(fetchedHistory);
            setStats(fetchedStats);
        } catch (error) {
            console.error(error);
        } finally {
            setLoading(false);
        }
    };

    const handleDelete = () => {
        Alert.alert(
            'Delete Customer',
            'Are you sure you want to delete this customer? This action cannot be undone immediately via UI.',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        setDeleting(true);
                        try {
                            await CustomerService.softDeleteCustomer(customerId);
                            dispatch(removeCustomerFromState(customerId));
                            router.back();
                        } catch (error) {
                            Alert.alert('Error', 'Failed to delete customer');
                        } finally {
                            setDeleting(false);
                        }
                    }
                }
            ]
        );
    };

    return (
        <ScreenLayout>
            <Stack.Screen options={{ title: customer?.name || 'Customer', headerBackTitle: 'Dashboard' }} />

            {!customer ? (
                <Text className="mt-4 text-center text-gray-500">Customer not found.</Text>
            ) : (
                <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 40 }}>
                    {/* Profile Card */}
                    <View className="bg-white p-4 rounded-xl shadow-sm border border-gray-100 mb-4 mt-2">
                        <View className="flex-row justify-between mb-2">
                            <Text className="text-gray-500 font-medium">Mobile</Text>
                            <Text className="text-gray-900">{customer.mobile}</Text>
                        </View>
                        <View className="flex-row justify-between mb-2">
                            <Text className="text-gray-500 font-medium">Frequency</Text>
                            <Text className="text-gray-900">{customer.frequency}</Text>
                        </View>
                        <View className="flex-row justify-between mb-2">
                            <Text className="text-gray-500 font-medium">Default Qty</Text>
                            <Text className="text-gray-900">{customer.quantity}</Text>
                        </View>
                        <View className="mt-2 pt-2 border-t border-gray-50">
                            <Text className="text-gray-500 font-medium mb-1">Address</Text>
                            <Text className="text-gray-900">{customer.address || 'No address provided'}</Text>
                        </View>
                    </View>

                    {/* Monthly Stats */}
                    <View className="flex-row gap-4 mb-6">
                        <View className="flex-1 bg-blue-50 p-4 rounded-xl border border-blue-100 items-center">
                            <Text className="text-blue-600 font-bold text-2xl">{stats.totalDeliveries}</Text>
                            <Text className="text-blue-400 text-xs uppercase font-semibold">Deliveries (This Month)</Text>
                        </View>
                        <View className="flex-1 bg-purple-50 p-4 rounded-xl border border-purple-100 items-center">
                            <Text className="text-purple-600 font-bold text-2xl">{stats.totalQuantity}</Text>
                            <Text className="text-purple-400 text-xs uppercase font-semibold">Total Quantity</Text>
                        </View>
                    </View>

                    {/* History List */}
                    <Text className="text-lg font-bold text-gray-900 mb-3">Recent History</Text>

                    {loading ? (
                        <ActivityIndicator color={COLORS.primary} />
                    ) : history.length === 0 ? (
                        <View className="bg-gray-50 p-6 rounded-xl border border-dashed border-gray-300 items-center mb-6">
                            <Text className="text-gray-400">No delivery history yet.</Text>
                        </View>
                    ) : (
                        <View className="bg-white rounded-xl border border-gray-100 overflow-hidden mb-6">
                            {history.map((item, index) => (
                                <View
                                    key={item.id}
                                    className={`flex-row justify-between p-4 ${index !== history.length - 1 ? 'border-b border-gray-50' : ''
                                        }`}
                                >
                                    <View>
                                        <Text className="text-gray-900 font-medium">
                                            {dayjs(item.delivery_date).format('DD MMM YYYY')}
                                        </Text>
                                        <Text className="text-gray-400 text-xs">
                                            {dayjs(item.delivery_date).format('dddd')}
                                        </Text>
                                    </View>
                                    <View className="flex-row items-center">
                                        <Text className="text-gray-900 font-bold text-base mr-1">
                                            {item.quantity}
                                        </Text>
                                        <Text className="text-gray-400 text-xs">Campers</Text>
                                    </View>
                                </View>
                            ))}
                        </View>
                    )}

                    <Button
                        title="Delete Customer"
                        variant="danger"
                        onPress={handleDelete}
                        loading={deleting}
                    />

                    <View className="h-10" />
                </ScrollView>
            )}
        </ScreenLayout>
    );
}
