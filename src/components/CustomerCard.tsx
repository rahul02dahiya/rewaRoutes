import React from 'react';
import { Alert, Text, TouchableOpacity, View } from 'react-native';
import { Customer } from '../store/slices/customerSlice';

interface CustomerCardProps {
    customer: Customer;
    isDelivered: boolean;
    onDeliver: (customer: Customer) => void;
    onPress?: (customer: Customer) => void;
}

export const CustomerCard: React.FC<CustomerCardProps> = ({
    customer,
    isDelivered,
    onDeliver,
    onPress
}) => {

    const handlePress = () => {
        if (isDelivered) {
            Alert.alert('Already Delivered', 'This customer has already received their delivery for today.');
            return;
        }
        onDeliver(customer);
    };

    return (
        <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => onPress && onPress(customer)}
            className="bg-white mx-4 mb-3 rounded-xl p-4 shadow-sm border border-gray-100"
        >
            <View className="flex-row justify-between items-start">
                <View className="flex-1 mr-4">
                    <View className="flex-row items-center mb-1">
                        <Text className="text-lg font-bold text-gray-900 mr-2">{customer.name}</Text>
                        {isDelivered ? (
                            <Text className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full font-medium">Delivered</Text>
                        ) : (
                            <Text className="text-xs bg-gray-100 text-gray-500 px-2 py-0.5 rounded-full font-medium">Pending</Text>
                        )}
                    </View>
                    <Text className="text-gray-500 text-sm mb-1">{customer.mobile}</Text>
                    {customer.address ? (
                        <Text className="text-gray-400 text-xs" numberOfLines={1}>{customer.address}</Text>
                    ) : null}
                </View>

                <TouchableOpacity
                    onPress={handlePress}
                    disabled={isDelivered}
                    className={`h-10 px-4 rounded-lg justify-center items-center ${isDelivered ? 'bg-gray-100' : 'bg-blue-600'
                        }`}
                >
                    <Text className={`font-bold ${isDelivered ? 'text-gray-400' : 'text-white'}`}>
                        {isDelivered ? '✅ Done' : `Deliver (${customer.quantity})`}
                    </Text>
                </TouchableOpacity>
            </View>

            <View className="mt-2 pt-2 border-t border-gray-50 flex-row justify-between">
                <Text className="text-xs text-gray-400">Freq: {customer.frequency}</Text>
            </View>
        </TouchableOpacity>
    );
};
