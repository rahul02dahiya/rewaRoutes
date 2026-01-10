import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Alert, Switch, Text, TouchableOpacity, View } from 'react-native';
import { Delivery } from '../services/deliveryService';
import { Customer } from '../store/slices/customerSlice';

interface CustomerCardProps {
    customer: Customer;
    deliveryData?: Delivery;
    isToday?: boolean;
    onSaveDelivery: (data: { customerId: number, quantity: number, returned: number, payment: 'paid' | 'unpaid' }) => void;
    onUpdateDelivery: (data: { deliveryId: number, quantity: number, returned: number, payment: 'paid' | 'unpaid' }) => void;
    onDeleteDelivery: (deliveryId: number) => void;
    onPress?: (customer: Customer) => void;
    isExpanded?: boolean;
    onToggleExpand?: () => void;
}


export const CustomerCard: React.FC<CustomerCardProps> = ({
    customer,
    deliveryData,
    isToday = false,
    onSaveDelivery,
    onUpdateDelivery,
    onDeleteDelivery,
    onPress,
    isExpanded = false,
    onToggleExpand
}) => {
    const isDelivered = !!deliveryData;


    // Local state for delivery modifications
    const [qty, setQty] = useState(customer.quantity);
    const [returned, setReturned] = useState(customer.quantity);
    const [payment, setPayment] = useState<'unpaid' | 'paid'>('unpaid');



    useEffect(() => {
        if (isExpanded && isDelivered && deliveryData) {
            setQty(deliveryData.quantity);
            setReturned(deliveryData.returned_quantity || 0);
            setPayment(deliveryData.payment_status || 'unpaid');
        } else if (isExpanded && !isDelivered) {
            setQty(customer.quantity);
            setReturned(customer.quantity);
            setPayment('unpaid');
        }
    }, [isExpanded, isDelivered, deliveryData, customer]);



    const handleSave = () => {
        // ... (data prep)
        const data = {
            customerId: customer.id,
            quantity: qty,
            returned: returned,
            payment: payment
        };

        if (isDelivered && deliveryData) {
            onUpdateDelivery({ ...data, deliveryId: deliveryData.id });
        } else {
            onSaveDelivery(data);
        }
        if (onToggleExpand) onToggleExpand(); // Close after save
    };

    const handleUndoOrReset = () => {
        if (isDelivered && deliveryData) {
            Alert.alert(
                "Reset Delivery?",
                "This will remove the delivery record and move it back to Todo.",
                [
                    { text: "Cancel", style: "cancel" },
                    {
                        text: "Reset",
                        style: "destructive",
                        onPress: () => {
                            onDeleteDelivery(deliveryData.id);
                            if (onToggleExpand) onToggleExpand();
                        }
                    }
                ]
            );
        } else {
            if (onToggleExpand) onToggleExpand();
        }
    };

    const toggleExpanded = () => {
        if (onToggleExpand) onToggleExpand();
    };

    const renderPaymentFlipper = () => (
        <View className="items-end">
            <Switch
                value={payment === 'paid'}
                onValueChange={(val) => setPayment(val ? 'paid' : 'unpaid')}
                trackColor={{ false: '#e2e8f0', true: '#bbf7d0' }}
                thumbColor={payment === 'paid' ? '#22c55e' : '#94a3b8'}
                style={{ transform: [{ scale: 1.2 }] }}
            />
            <Text className={`text-[10px] font-bold mt-1 mr-2 ${payment === 'paid' ? 'text-green-700' : 'text-slate-400'}`}>
                {payment === 'paid' ? 'PAID' : 'UNPAID'}
            </Text>
        </View>
    );

    const renderControls = () => (
        <View className="mt-4 pt-4 border-t border-gray-100">
            {/* Quantity Modification Controls */}
            <View className="space-y-4 mb-6">
                <View>
                    <Text className="text-xs font-semibold text-slate-500 mb-2 uppercase tracking-wider">Delivered Quantity</Text>
                    <View className="flex-row items-center bg-gray-50 rounded-xl p-1.5 border border-gray-100">
                        <TouchableOpacity
                            onPress={() => setQty(Math.max(1, qty - 1))}
                            className="bg-white w-12 h-10 rounded-lg items-center justify-center shadow-sm border border-gray-100 active:scale-95"
                        >
                            <Ionicons name="remove" size={20} color="#334155" />
                        </TouchableOpacity>
                        <Text className="flex-1 text-center text-xl font-bold text-slate-800">{qty}</Text>
                        <TouchableOpacity
                            onPress={() => setQty(qty + 1)}
                            className="bg-white w-12 h-10 rounded-lg items-center justify-center shadow-sm border border-gray-100 active:scale-95"
                        >
                            <Ionicons name="add" size={20} color="#334155" />
                        </TouchableOpacity>
                    </View>
                </View>

                <View>
                    <Text className="text-xs font-semibold text-slate-500 mb-2 uppercase tracking-wider">Empty Returned</Text>
                    <View className="flex-row items-center bg-gray-50 rounded-xl p-1.5 border border-gray-100">
                        <TouchableOpacity
                            onPress={() => setReturned(Math.max(0, returned - 1))}
                            className="bg-white w-12 h-10 rounded-lg items-center justify-center shadow-sm border border-gray-100 active:scale-95"
                        >
                            <Ionicons name="remove" size={20} color="#334155" />
                        </TouchableOpacity>
                        <Text className="flex-1 text-center text-xl font-bold text-slate-800">{returned}</Text>
                        <TouchableOpacity
                            onPress={() => setReturned(returned + 1)}
                            className="bg-white w-12 h-10 rounded-lg items-center justify-center shadow-sm border border-gray-100 active:scale-95"
                        >
                            <Ionicons name="add" size={20} color="#334155" />
                        </TouchableOpacity>
                    </View>
                </View>
            </View>

            {/* Action Buttons */}
            <View className="flex-row gap-3">
                <TouchableOpacity
                    onPress={handleUndoOrReset}
                    className="flex-1 py-3.5 rounded-xl items-center justify-center bg-red-50 border border-red-100"
                >
                    <Text className="font-semibold text-red-500">
                        {isDelivered ? 'Reset' : 'Cancel'}
                    </Text>
                </TouchableOpacity>

                <TouchableOpacity
                    onPress={handleSave}
                    className="flex-1 py-3.5 bg-blue-600 rounded-xl items-center justify-center shadow-lg shadow-blue-200"
                >
                    <Text className="text-white font-semibold">Save</Text>
                </TouchableOpacity>
            </View>
        </View>
    );

    const renderDeliveredContent = () => (
        <View className="flex-1">
            <View className="flex-row items-start justify-between mb-2">
                <View>
                    <Text className="text-lg font-bold text-slate-800">{customer.name}</Text>
                    <Text className="text-gray-500 text-sm font-medium">{customer.mobile}</Text>
                    {customer.address && (
                        <Text className="text-gray-400 text-xs mt-1" numberOfLines={1}>📍 {customer.address}</Text>
                    )}
                </View>
                {/* Action Button (Top Right) */}
                <View className="ml-2">
                    {isExpanded ? renderPaymentFlipper() : (
                        isToday && (
                            <TouchableOpacity onPress={toggleExpanded} className="p-2 bg-slate-50 rounded-full border border-slate-100">
                                <Ionicons name="options" size={24} color="#64748b" />
                            </TouchableOpacity>
                        )
                    )}
                </View>
            </View>

            {!isExpanded && (
                <View className="flex-row items-center justify-between mt-2">
                    <View className="flex-row items-center space-x-2">
                        <View className="bg-emerald-100 px-3 py-1 rounded-full border border-emerald-200">
                            <Text className="text-xs text-emerald-800 font-bold">
                                {deliveryData?.quantity} Delivered
                            </Text>
                        </View>
                        {deliveryData?.returned_quantity ? (
                            <View className="bg-yellow-100 mx-2 px-3 py-1 rounded-full border border-yellow-200">
                                <Text className="text-xs text-yellow-600 font-medium">
                                    {deliveryData.returned_quantity} Returned
                                </Text>
                            </View>
                        ) : null}

                        {/* Payment Status Badge */}
                        {deliveryData?.payment_status === 'paid' && (
                            <View className="px-3 py-1 rounded-full border bg-green-100 border-green-200">
                                <Text className="text-xs font-bold text-green-700">PAID</Text>
                            </View>
                        )}
                    </View>
                </View>
            )}
        </View>
    );

    const renderTodoContent = () => (
        <View className="flex-row justify-between items-start w-full">
            <View className="flex-1 mr-4">
                <Text className="text-lg font-bold text-slate-800 mb-1">{customer.name}</Text>
                <Text className="text-gray-500 text-sm font-medium">{customer.mobile}</Text>
                {customer.address && (
                    <Text className="text-gray-400 text-xs mt-1" numberOfLines={1}>📍 {customer.address}</Text>
                )}
                {/* Default Quantity Display */}
                <View className="bg-blue-50 self-start px-2 py-0.5 rounded-md border border-blue-100 mt-2">
                    <Text className="text-blue-700 text-xs font-semibold">
                        Default Qty: {customer.quantity}
                    </Text>
                </View>
            </View>

            {/* Card Actions */}
            <View className="items-end space-y-3">
                {isExpanded ? (
                    renderPaymentFlipper()
                ) : (
                    <View className="items-center space-y-3">
                        {/* Only show Add button if date is valid */}
                        {isToday && (
                            <TouchableOpacity
                                onPress={toggleExpanded}
                                className="h-12 w-12 rounded-full justify-center items-center shadow-sm bg-blue-600"
                            >
                                <Text className="text-white text-3xl">+</Text>
                            </TouchableOpacity>
                        )}
                    </View>
                )}
            </View>
        </View>
    );

    return (
        <TouchableOpacity
            activeOpacity={1}
            onPress={() => !isExpanded && onPress && onPress(customer)}
            className={`mx-5 mb-3 rounded-2xl p-4 border ${isExpanded
                ? 'bg-white border-blue-200 shadow-md my-2'
                : isDelivered
                    ? 'bg-slate-50/50 border-slate-200'
                    : 'bg-white border-gray-100 shadow-sm'
                }`}
        >
            {isDelivered ? renderDeliveredContent() : renderTodoContent()}
            {isExpanded && renderControls()}
        </TouchableOpacity>
    );
};

