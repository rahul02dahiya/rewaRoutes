import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import dayjs from 'dayjs';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Platform, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { useDispatch, useSelector } from 'react-redux';

import { ScreenLayout } from '../../src/components/ScreenLayout';
import { Button } from '../../src/components/ui/Button';
import { COLORS } from '../../src/constants/theme';
import * as CustomerService from '../../src/services/customerService';
import { Delivery, getDeliveriesInRange, getStatsInRange, MonthlyStats } from '../../src/services/deliveryService';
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

    // Date Range State (Defaults to Current Month)
    const [startDate, setStartDate] = useState(dayjs().startOf('month').format('YYYY-MM-DD'));
    const [endDate, setEndDate] = useState(dayjs().endOf('month').format('YYYY-MM-DD'));

    const [history, setHistory] = useState<Delivery[]>([]);
    const [stats, setStats] = useState<MonthlyStats>({ totalDeliveries: 0, totalQuantity: 0 });
    const [loading, setLoading] = useState(true);
    const [deleting, setDeleting] = useState(false);


    const [showStartPicker, setShowStartPicker] = useState(false);
    const [showEndPicker, setShowEndPicker] = useState(false);

    useEffect(() => {
        if (customerId) {
            loadData();
        }
    }, [customerId, startDate, endDate]); // Re-fetch data when filters change

    const loadData = async () => {
        try {
            setLoading(true);
            const [fetchedHistory, fetchedStats] = await Promise.all([
                getDeliveriesInRange(customerId, startDate, endDate),
                getStatsInRange(customerId, startDate, endDate)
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

    const handleEdit = () => {
        router.push({ pathname: '/add-customer', params: { id: customerId } });
    };

    return (
        <ScreenLayout>
            <Stack.Screen options={{
                title: customer?.name || 'Customer',
                headerBackTitle: 'Dashboard',
                headerRight: () => (
                    <TouchableOpacity onPress={handleEdit}>
                        <Ionicons name="pencil" size={20} color={COLORS.primary} />
                    </TouchableOpacity>
                )
            }} />

            {!customer ? (
                <Text className="mt-4 text-center text-gray-500">Customer not found.</Text>
            ) : (
                <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 40 }}>
                    <View className="mb-4">
                        <Text className="text-2xl font-bold text-gray-900">{customer.name}</Text>
                    </View>

                    {/* Customer Information Card */}
                    <View className="bg-white p-4 rounded-xl shadow-sm border border-gray-100 mb-4">
                        <View className="flex-row justify-between mb-2">
                            <Text className="text-gray-500 font-medium">Mobile</Text>
                            <Text className="text-gray-900">{customer.mobile}</Text>
                        </View>
                        <View className="flex-row justify-between mb-2">
                            <Text className="text-gray-500 font-medium">Frequency</Text>
                            <Text className="text-gray-900">{customer.frequency}</Text>
                        </View>
                        <View className="flex-row justify-between mb-2">
                            <Text className="text-gray-500 font-medium">Joining Date</Text>
                            <Text className="text-gray-900">{customer.start_date ? dayjs(customer.start_date).format('D MMM, YYYY') : '-'}</Text>
                        </View>
                        <View className="flex-row justify-between mb-2">
                            <Text className="text-gray-500 font-medium">Price</Text>
                            <Text className="text-gray-900">₹{customer.price}</Text>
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

                    {/* Date Range Filter Controls */}
                    <View className="mb-4">
                        <Text className="text-gray-900 font-bold mb-2">History Range</Text>
                        <View className="flex-row gap-3">
                            <TouchableOpacity
                                onPress={() => setShowStartPicker(true)}
                                className="flex-1 bg-white border border-gray-200 p-3 rounded-xl flex-row items-center justify-between"
                            >
                                <View>
                                    <Text className="text-gray-500 text-xs">Start Date</Text>
                                    <Text className="text-gray-900 font-medium">{dayjs(startDate).format('DD MMM, YY')}</Text>
                                </View>
                                <Ionicons name="calendar-outline" size={18} color="#6B7280" />
                            </TouchableOpacity>

                            <TouchableOpacity
                                onPress={() => setShowEndPicker(true)}
                                className="flex-1 bg-white border border-gray-200 p-3 rounded-xl flex-row items-center justify-between"
                            >
                                <View>
                                    <Text className="text-gray-500 text-xs">End Date</Text>
                                    <Text className="text-gray-900 font-medium">{dayjs(endDate).format('DD MMM, YY')}</Text>
                                </View>
                                <Ionicons name="calendar-outline" size={18} color="#6B7280" />
                            </TouchableOpacity>
                        </View>
                    </View>

                    {/* Monthly Statistics */}
                    <View className="flex-row gap-4 mb-6">
                        <View className="flex-1 bg-blue-50 p-4 rounded-xl border border-blue-100 items-center">
                            <Text className="text-blue-600 font-bold text-2xl">{stats.totalDeliveries}</Text>
                            <Text className="text-blue-400 text-xs uppercase font-semibold">Deliveries</Text>
                        </View>
                        <View className="flex-1 bg-purple-50 p-4 rounded-xl border border-purple-100 items-center">
                            <Text className="text-purple-600 font-bold text-2xl">{stats.totalQuantity}</Text>
                            <Text className="text-purple-400 text-xs uppercase font-semibold">Total Quantity</Text>
                        </View>
                    </View>

                    {/* Recent Delivery History List */}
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
                                    className={`flex-row justify-between items-center p-4 ${index !== history.length - 1 ? 'border-b border-gray-50' : ''
                                        }`}
                                >
                                    {/* Date */}
                                    <View className="flex-1">
                                        <Text className="text-gray-900 font-medium">
                                            {dayjs(item.delivery_date).format('DD MMM, YYYY')}
                                        </Text>
                                        <Text className="text-gray-400 text-xs">
                                            {dayjs(item.delivery_date).format('dddd')}
                                        </Text>
                                    </View>

                                    {/* Quantities */}
                                    <View className="flex-1 items-center">
                                        <Text className="text-gray-900 font-bold text-base">
                                            {item.quantity} <Text className="text-gray-400 text-xs font-normal">Del</Text>
                                        </Text>
                                        <Text className="text-gray-500 text-xs">
                                            {item.returned_quantity} <Text className="text-gray-400">Ret</Text>
                                        </Text>
                                    </View>

                                    {/* Payment Status */}
                                    <View className={`px-2 py-1 rounded-full border ${item.payment_status === 'paid'
                                        ? 'bg-green-100 border-green-200'
                                        : 'bg-red-100 border-red-200'
                                        }`}>
                                        <Text className={`text-[10px] font-bold ${item.payment_status === 'paid'
                                            ? 'text-green-700'
                                            : 'text-red-700'
                                            }`}>
                                            {item.payment_status === 'paid' ? 'PAID' : 'UNPAID'}
                                        </Text>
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

            {/* Date Pickers */}
            {(showStartPicker || showEndPicker) && (
                Platform.OS === 'ios' ? (
                    <View className="absolute bottom-0 left-0 right-0 bg-white shadow-lg p-4 border-t border-gray-200 z-50">
                        <View className="flex-row justify-between mb-4">
                            <TouchableOpacity onPress={() => { setShowStartPicker(false); setShowEndPicker(false); }}>
                                <Text className="text-gray-500 font-medium">Cancel</Text>
                            </TouchableOpacity>
                            <Text className="font-bold text-gray-900">Select Date</Text>
                            <TouchableOpacity onPress={() => { setShowStartPicker(false); setShowEndPicker(false); }}>
                                <Text className="text-blue-600 font-bold">Done</Text>
                            </TouchableOpacity>
                        </View>
                        <DateTimePicker
                            value={dayjs(showStartPicker ? startDate : endDate).toDate()}
                            mode="date"
                            display="spinner"
                            minimumDate={showStartPicker && customer?.start_date ? new Date(customer.start_date) : undefined}
                            maximumDate={new Date()} // Cannot go beyond today
                            onChange={(event, selectedDate) => {
                                if (selectedDate) {
                                    const dateStr = dayjs(selectedDate).format('YYYY-MM-DD');
                                    if (showStartPicker) setStartDate(dateStr);
                                    else setEndDate(dateStr);
                                }
                            }}
                        />
                    </View>
                ) : (
                    <DateTimePicker
                        value={dayjs(showStartPicker ? startDate : endDate).toDate()}
                        mode="date"
                        display="default"
                        minimumDate={showStartPicker && customer?.start_date ? new Date(customer.start_date) : undefined}
                        maximumDate={new Date()} // Cannot go beyond today
                        onChange={(event, selectedDate) => {
                            setShowStartPicker(false);
                            setShowEndPicker(false);
                            if (event.type !== 'dismissed' && selectedDate) {
                                const dateStr = dayjs(selectedDate).format('YYYY-MM-DD');
                                if (showStartPicker) setStartDate(dateStr);
                                else setEndDate(dateStr);
                            }
                        }}
                    />
                )
            )}
        </ScreenLayout>
    );
}
