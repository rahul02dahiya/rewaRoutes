import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import dayjs from 'dayjs';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDispatch, useSelector } from 'react-redux';
import * as CustomerService from '../src/services/customerService';
import { RootState } from '../src/store';
import { addCustomerToState, updateCustomerInState } from '../src/store/slices/customerSlice';

export default function AddCustomerScreen() {
    const router = useRouter();
    const dispatch = useDispatch();
    const insets = useSafeAreaInsets();

    // Determine mode based on presence of 'id' parameter
    const { id } = useLocalSearchParams();
    const customerId = id ? Number(id) : null;
    const isEditMode = !!customerId;

    const customerToEdit = useSelector((state: RootState) =>
        isEditMode ? state.customers.customers.find(c => c.id === customerId) : null
    );

    const [loading, setLoading] = useState(false);
    const [showDatePicker, setShowDatePicker] = useState(false);

    const [form, setForm] = useState({
        name: customerToEdit?.name || '',
        mobile: customerToEdit?.mobile || '',
        address: customerToEdit?.address || '',
        frequency: customerToEdit?.frequency || 'Daily',
        quantity: customerToEdit?.quantity || 1,
        price: customerToEdit?.price ? customerToEdit.price.toString() : '',
        startDate: customerToEdit?.start_date || dayjs().format('YYYY-MM-DD'),
    });

    // State for selected days when Frequency is 'Custom'
    const [customDays, setCustomDays] = useState<string[]>(
        customerToEdit?.custom_days ? customerToEdit.custom_days.split(',') : []
    );

    const [errors, setErrors] = useState<Record<string, string>>({});

    const FREQUENCY_OPTIONS = [
        { label: 'Every Day', value: 'Daily' },
        { label: 'Alternate Days', value: 'Alternate' },
        { label: 'Weekly', value: 'Weekly' },
        { label: 'Custom Days', value: 'Custom' },
    ];

    const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

    const toggleDay = (day: string) => {
        if (customDays.includes(day)) {
            setCustomDays(customDays.filter(d => d !== day));
        } else {
            setCustomDays([...customDays, day]);
        }
    };

    const validate = () => {
        const newErrors: Record<string, string> = {};
        if (!form.name.trim()) newErrors.name = 'Name is required';
        if (!form.mobile.trim()) newErrors.mobile = 'Phone is required';
        else if (form.mobile.length < 10) newErrors.mobile = 'Invalid phone number';
        if (!form.price.trim()) newErrors.price = 'Price is required';
        if (form.frequency === 'Custom' && customDays.length === 0) {
            newErrors.frequency = 'Select at least one day';
        }

        // Simple Date validation (regex YYYY-MM-DD)
        if (!/^\d{4}-\d{2}-\d{2}$/.test(form.startDate)) newErrors.startDate = 'Invalid Date Format';

        setErrors(newErrors);
        return Object.keys(newErrors).length === 0;
    };

    const handleSubmit = async () => {
        if (!validate()) return;
        setLoading(true);

        try {
            const customerData = {
                name: form.name,
                mobile: form.mobile,
                address: form.address,
                frequency: form.frequency,
                quantity: form.quantity,
                price: Number(form.price),
                custom_days: form.frequency === 'Custom' ? customDays.join(',') : undefined,
                start_date: form.startDate,
            };

            if (isEditMode && customerId) {
                // Update existing customer details
                const updatedCustomer = { ...customerData, id: customerId, is_active: 1 };
                await CustomerService.updateCustomer(updatedCustomer);
                dispatch(updateCustomerInState(updatedCustomer));
                Alert.alert('Success', 'Customer updated successfully', [
                    { text: 'OK', onPress: () => router.back() }
                ]);
            } else {
                // Create new customer
                const id = await CustomerService.addCustomer(customerData);
                dispatch(addCustomerToState({ ...customerData, id, is_active: 1 }));
                Alert.alert('Success', 'Customer added successfully', [
                    { text: 'OK', onPress: () => router.back() }
                ]);
            }
        } catch (error) {
            console.error(error);
            Alert.alert('Error', `Failed to ${isEditMode ? 'update' : 'add'} customer`);
        } finally {
            setLoading(false);
        }
    };

    const isFormValid = form.name.trim() && form.mobile.trim().length >= 10 && form.price.trim();

    return (
        <View className="flex-1 bg-gray-50">
            {/* Header */}
            <View className="bg-[#0066FF] pt-12 pb-4 px-4 shadow-sm">
                <View className="flex-row items-center">
                    <TouchableOpacity onPress={() => router.back()} className="mr-3">
                        <Ionicons name="arrow-back" size={24} color="white" />
                    </TouchableOpacity>
                    <Text className="text-white text-xl font-bold">{isEditMode ? 'Edit Customer' : 'Add Customer'}</Text>
                </View>
            </View>

            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                className="flex-1"
                keyboardVerticalOffset={100}
            >
                <ScrollView className="flex-1 px-4 pt-6" contentContainerStyle={{ paddingBottom: 150 }}>

                    {/* Name */}
                    <View className="mb-4">
                        <Text className="text-gray-700 font-medium mb-1.5 ml-1">Name</Text>
                        <TextInput
                            placeholder="Customer name"
                            placeholderTextColor="#9CA3AF"
                            className="text-base text-gray-900 bg-white border border-gray-200 rounded-xl px-4 py-3"
                            value={form.name}
                            onChangeText={(t) => setForm({ ...form, name: t })}
                        />
                        {errors.name && <Text className="text-red-500 text-xs mt-1 ml-1">{errors.name}</Text>}
                    </View>

                    {/* Phone & Start Date Row */}
                    <View className="flex-row gap-x-4 mb-4">
                        <View className="flex-1">
                            <Text className="text-gray-700 font-medium mb-1.5 ml-1">Phone</Text>
                            <TextInput
                                placeholder="Phone"
                                placeholderTextColor="#9CA3AF"
                                keyboardType="phone-pad"
                                className="text-base text-gray-900 bg-white border border-gray-200 rounded-xl px-4 py-3"
                                value={form.mobile}
                                onChangeText={(t) => setForm({ ...form, mobile: t })}
                                maxLength={10}
                            />
                            {errors.mobile && <Text className="text-red-500 text-xs mt-1 ml-1">{errors.mobile}</Text>}
                        </View>
                        <View className="flex-1">
                            <Text className="text-gray-700 font-medium mb-1.5 ml-1">Start Date</Text>
                            <TouchableOpacity
                                onPress={() => setShowDatePicker(true)}
                                className="bg-white border border-gray-200 rounded-xl px-4 py-3 flex-row items-center justify-between"
                            >
                                <Text className="text-base text-gray-900">
                                    {form.startDate}
                                </Text>
                                <Ionicons name="calendar-outline" size={18} color="#6B7280" />
                            </TouchableOpacity>
                            {errors.startDate && <Text className="text-red-500 text-xs mt-1 ml-1">{errors.startDate}</Text>}
                        </View>
                    </View>

                    {/* Address */}
                    <View className="mb-4">
                        <Text className="text-gray-700 font-medium mb-1.5 ml-1">Address</Text>
                        <TextInput
                            placeholder="Delivery address"
                            placeholderTextColor="#9CA3AF"
                            className="text-base text-gray-900 bg-white border border-gray-200 rounded-xl px-4 py-3 h-24 text-top"
                            multiline
                            textAlignVertical="top"
                            value={form.address}
                            onChangeText={(t) => setForm({ ...form, address: t })}
                        />
                    </View>


                    {/* Quantity & Price Row */}
                    <View className="flex-row gap-x-4 mb-6">
                        {/* Quantity Stepper */}
                        <View className="flex-1">
                            <Text className="text-gray-700 font-medium mb-1.5 ml-1">Quantity</Text>
                            <View className="bg-white border border-gray-200 rounded-xl p-1 flex-row items-center justify-between h-[52px]">
                                <TouchableOpacity
                                    onPress={() => setForm(f => ({ ...f, quantity: Math.max(1, f.quantity - 1) }))}
                                    className="w-10 h-full bg-gray-50 rounded-lg items-center justify-center"
                                >
                                    <Text className="text-xl text-gray-600 font-bold">-</Text>
                                </TouchableOpacity>

                                <Text className="text-lg font-bold text-gray-900">{form.quantity}</Text>

                                <TouchableOpacity
                                    onPress={() => setForm(f => ({ ...f, quantity: f.quantity + 1 }))}
                                    className="w-10 h-full bg-gray-50 rounded-lg items-center justify-center"
                                >
                                    <Text className="text-xl text-gray-600 font-bold">+</Text>
                                </TouchableOpacity>
                            </View>
                        </View>

                        <View className="flex-1">
                            <Text className="text-gray-700 font-medium mb-1.5 ml-1">Price (₹)</Text>
                            <TextInput
                                placeholder="Price"
                                placeholderTextColor="#9CA3AF"
                                keyboardType="numeric"
                                className="text-base text-gray-900 bg-white border border-gray-200 rounded-xl px-4 h-[52px]"
                                value={form.price}
                                onChangeText={(t) => setForm({ ...form, price: t })}
                            />
                            {errors.price && <Text className="text-red-500 text-xs mt-1 ml-1">{errors.price}</Text>}
                        </View>
                    </View>

                    {/* Frequency Selector */}
                    <View className="mb-6">
                        <Text className="text-gray-700 font-medium mb-2 ml-1">Frequency</Text>
                        <View className="flex-row flex-wrap gap-2">
                            {FREQUENCY_OPTIONS.map((option) => (
                                <TouchableOpacity
                                    key={option.value}
                                    onPress={() => setForm({ ...form, frequency: option.value })}
                                    className={`px-4 py-2.5 rounded-lg border ${form.frequency === option.value
                                        ? 'bg-blue-600 border-blue-600'
                                        : 'bg-white border-gray-200'
                                        }`}
                                >
                                    <Text className={`font-medium ${form.frequency === option.value ? 'text-white' : 'text-gray-700'
                                        }`}>
                                        {option.label}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                        {errors.frequency && <Text className="text-red-500 text-xs mt-1 ml-1">{errors.frequency}</Text>}
                    </View>

                    {/* Custom Days Selector */}
                    {form.frequency === 'Custom' && (
                        <View className="mb-6 bg-white p-4 rounded-xl border border-gray-200">
                            <Text className="text-gray-700 font-medium mb-3">Select Delivery Days:</Text>
                            <View className="flex-row flex-wrap gap-2 justify-between">
                                {WEEKDAYS.map((day) => {
                                    const isSelected = customDays.includes(day);
                                    return (
                                        <TouchableOpacity
                                            key={day}
                                            onPress={() => toggleDay(day)}
                                            className={`w-10 h-10 rounded-full items-center justify-center border ${isSelected
                                                ? 'bg-blue-600 border-blue-600'
                                                : 'bg-gray-50 border-gray-200'
                                                }`}
                                        >
                                            <Text className={`text-xs font-bold ${isSelected ? 'text-white' : 'text-gray-500'}`}>
                                                {day}
                                            </Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>
                        </View>
                    )}

                </ScrollView>
            </KeyboardAvoidingView>

            {/* Save Button */}
            <View
                className="absolute bottom-0 left-0 right-0 p-4 bg-white border-t border-gray-100"
                style={{ paddingBottom: Math.max(insets.bottom, 16) }}
            >
                <TouchableOpacity
                    onPress={handleSubmit}
                    disabled={loading}
                    className={`w-full py-4 rounded-xl items-center shadow-sm ${loading ? 'opacity-70' : ''}`}
                    style={{ backgroundColor: isFormValid ? '#0066FF' : '#D1D5DB' }}
                >
                    <Text className={`font-bold text-lg ${isFormValid ? 'text-white' : 'text-gray-700'}`}>
                        {isEditMode ? 'Update Customer' : 'Save Customer'}
                    </Text>
                </TouchableOpacity>
            </View>

            {showDatePicker && (
                <DateTimePicker
                    value={dayjs(form.startDate).toDate()}
                    mode="date"
                    display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                    onChange={(event: any, selectedDate: any) => {
                        setShowDatePicker(false);
                        if (selectedDate) {
                            setForm({ ...form, startDate: dayjs(selectedDate).format('YYYY-MM-DD') });
                        }
                    }}
                />
            )}
        </View>
    );
}
