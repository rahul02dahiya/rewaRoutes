import { FlashList } from "@shopify/flash-list";
import { Link, useRouter } from "expo-router";
import React, { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Alert, Text, View } from "react-native";
import { useDispatch, useSelector } from "react-redux";

import * as CustomerService from "../src/services/customerService";
import { initDB } from "../src/services/db";
import * as DeliveryService from "../src/services/deliveryService";
import { RootState } from "../src/store";
import { setLoading as setCustomerLoading, setCustomers } from "../src/store/slices/customerSlice";
import { addDeliveryToState, setLoading as setDeliveryLoading, setSelectedDate, setTodayDeliveries } from "../src/store/slices/deliverySlice";

import { CustomerCard } from "../src/components/CustomerCard";
import { ScreenLayout } from "../src/components/ScreenLayout";
import { SearchHeader } from "../src/components/SearchHeader";
import { COLORS } from "../src/constants/theme";

export default function Dashboard() {
  const dispatch = useDispatch();
  const router = useRouter();

  const { customers, loading: customersLoading } = useSelector((state: RootState) => state.customers);
  const { todayDeliveries, loading: deliveriesLoading, selectedDate } = useSelector((state: RootState) => state.deliveries);

  const [searchQuery, setSearchQuery] = useState("");
  const [isReady, setIsReady] = useState(false);

  // Initialize DB and Fetch Data
  useEffect(() => {
    const initialize = async () => {
      await initDB();
      loadData();
      setIsReady(true);
    };
    initialize();
  }, [selectedDate]); // Reload if date changes

  const loadData = async () => {
    try {
      if (!isReady) dispatch(setCustomerLoading(true));
      dispatch(setDeliveryLoading(true));

      const [fetchedCustomers, fetchedDeliveries] = await Promise.all([
        CustomerService.getCustomers(),
        DeliveryService.getDeliveriesForDate(selectedDate)
      ]);

      dispatch(setCustomers(fetchedCustomers));
      dispatch(setTodayDeliveries(fetchedDeliveries));
    } catch (error) {
      console.error("Failed to load data", error);
      Alert.alert("Error", "Failed to load dashboard data");
    } finally {
      dispatch(setCustomerLoading(false));
      dispatch(setDeliveryLoading(false));
    }
  };

  // Filter Logic
  const filteredCustomers = useMemo(() => {
    if (!searchQuery) return customers;
    const query = searchQuery.toLowerCase();
    return customers.filter(c =>
      c.name.toLowerCase().includes(query) ||
      c.mobile.includes(query)
    );
  }, [customers, searchQuery]);

  // Delivery Action
  const handleDeliver = async (customer: any) => {
    try {
      const deliveryData = {
        customer_id: customer.id,
        delivery_date: selectedDate,
        quantity: customer.quantity
      };

      const id = await DeliveryService.addDelivery(deliveryData);
      dispatch(addDeliveryToState({ ...deliveryData, id }));

      // Optional: Vibration or Toast here
    } catch (error: any) {
      Alert.alert("Error", error.message || "Failed to mark delivered");
    }
  };

  // Render Item for FlashList
  const renderItem = ({ item }: { item: any }) => {
    const isDelivered = todayDeliveries.some(d => d.customer_id === item.id);
    return (
      <CustomerCard
        customer={item}
        isDelivered={isDelivered}
        onDeliver={handleDeliver}
        onPress={(c) => router.push(`/customer/${c.id}` as any)}
      />
    );
  };

  if (!isReady || (customersLoading && customers.length === 0)) {
    return (
      <View className="flex-1 justify-center items-center bg-gray-50">
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text className="mt-4 text-gray-500">Loading Routes...</Text>
      </View>
    );
  }

  return (
    <ScreenLayout noPadding>
      <SearchHeader
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        selectedDate={selectedDate}
        onDateChange={(date) => dispatch(setSelectedDate(date))}
      />

      {/* Stats Header */}
      <View className="px-4 py-3 bg-blue-50 flex-row justify-between items-center border-b border-blue-100">
        <Text className="text-blue-800 font-medium">
          Progress: {todayDeliveries.length} / {customers.length}
        </Text>
        <Link href={"/add-customer" as any} className="text-blue-600 font-bold">
          + Add Customer
        </Link>
      </View>

      <View className="flex-1 w-full h-full">
        <FlashList
          data={filteredCustomers}
          renderItem={renderItem}
          // @ts-ignore
          estimatedItemSize={120}
          contentContainerStyle={{ paddingVertical: 12 }}
          ListEmptyComponent={() => (
            <View className="items-center mt-20">
              <Text className="text-gray-400 text-lg">No customers found.</Text>
            </View>
          )}
        />
      </View>
    </ScreenLayout>
  );
}
