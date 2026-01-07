import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Alert, ScrollView, Switch, Text, View } from 'react-native';
import { useDispatch } from 'react-redux';
import { ScreenLayout } from '../src/components/ScreenLayout';
import { Button } from '../src/components/ui/Button';
import { Input } from '../src/components/ui/Input';
import * as ContactService from '../src/services/contactService';
import * as CustomerService from '../src/services/customerService';
import { addCustomerToState } from '../src/store/slices/customerSlice';

export default function AddCustomerScreen() {
    const router = useRouter();
    const dispatch = useDispatch();

    const [loading, setLoading] = useState(false);
    const [saveToContacts, setSaveToContacts] = useState(false);

    const [form, setForm] = useState({
        name: '',
        mobile: '',
        address: '',
        frequency: 'Daily',
        quantity: '1',
    });

    const [errors, setErrors] = useState<Record<string, string>>({});

    const validate = () => {
        const newErrors: Record<string, string> = {};
        if (!form.name.trim()) newErrors.name = 'Name is required';
        if (!form.mobile.trim()) newErrors.mobile = 'Mobile number is required';
        else if (form.mobile.length < 10) newErrors.mobile = 'Invalid mobile number';
        if (!form.quantity.trim() || isNaN(Number(form.quantity)) || Number(form.quantity) < 1) {
            newErrors.quantity = 'Valid quantity is required';
        }

        setErrors(newErrors);
        return Object.keys(newErrors).length === 0;
    };

    const handleSubmit = async () => {
        if (!validate()) return;
        setLoading(true);

        try {
            // 1. Add to SQLite
            const customerData = {
                name: form.name,
                mobile: form.mobile,
                address: form.address,
                frequency: form.frequency,
                quantity: Number(form.quantity),
            };

            const id = await CustomerService.addCustomer(customerData);

            // 2. Add to Contacts (if enabled)
            if (saveToContacts) {
                const hasPermission = await ContactService.requestPermissions();
                if (hasPermission) {
                    await ContactService.addContact(form.name, form.mobile);
                } else {
                    Alert.alert('Permission Denied', 'Could not save to contacts.');
                }
            }

            // 3. Update Redux State
            dispatch(addCustomerToState({ ...customerData, id, is_active: 1 }));

            Alert.alert('Success', 'Customer added successfully', [
                { text: 'OK', onPress: () => router.back() }
            ]);
        } catch (error) {
            console.error(error);
            Alert.alert('Error', 'Failed to add customer');
        } finally {
            setLoading(false);
        }
    };

    return (
        <ScreenLayout>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 24 }}>
                <Text className="text-2xl font-bold text-gray-900 mb-6">Add New Customer</Text>

                <Input
                    label="Customer Name"
                    placeholder="Enter full name"
                    value={form.name}
                    onChangeText={(t) => setForm({ ...form, name: t })}
                    error={errors.name}
                />

                <Input
                    label="Mobile Number"
                    placeholder="10-digit mobile number"
                    keyboardType="phone-pad"
                    value={form.mobile}
                    onChangeText={(t) => setForm({ ...form, mobile: t })}
                    error={errors.mobile}
                    maxLength={10}
                />

                <Input
                    label="Address"
                    placeholder="House no, Area, Landmark"
                    value={form.address}
                    onChangeText={(t) => setForm({ ...form, address: t })}
                    multiline
                    numberOfLines={3}
                    style={{ textAlignVertical: 'top' }}
                />

                <View className="flex-row justify-between w-full gap-4">
                    <View className="flex-1">
                        {/* TODO: Select Dropdown for Frequency later, hardcoded for now */}
                        <Input
                            label="Frequency"
                            value={form.frequency}
                            editable={false} // Prevent edit for Phase 1
                        />
                    </View>
                    <View className="flex-1">
                        <Input
                            label="Quantity"
                            keyboardType="numeric"
                            value={form.quantity}
                            onChangeText={(t) => setForm({ ...form, quantity: t })}
                            error={errors.quantity}
                        />
                    </View>
                </View>

                <View className="flex-row items-center justify-between bg-white p-4 rounded-xl border border-gray-200 mb-6 mt-2">
                    <View>
                        <Text className="text-base font-medium text-gray-900">Save to Phonebook</Text>
                        <Text className="text-xs text-gray-500">Add contact to device</Text>
                    </View>
                    <Switch
                        value={saveToContacts}
                        onValueChange={setSaveToContacts}
                        trackColor={{ false: '#767577', true: '#2563EB' }}
                    />
                </View>

                <Button
                    title="Save Customer"
                    onPress={handleSubmit}
                    loading={loading}
                />

                <Button
                    title="Cancel"
                    variant="outline"
                    className="mt-3"
                    onPress={() => router.back()}
                />

            </ScrollView>
        </ScreenLayout>
    );
}
