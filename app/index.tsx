import { FlashListProps, FlashList as OriginalFlashList } from "@shopify/flash-list";
import { useRouter } from "expo-router";
import React, { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Alert, Text, TouchableOpacity, View } from "react-native";
import { useDispatch, useSelector } from "react-redux";

import * as CustomerService from "../src/services/customerService";
import { initDB } from "../src/services/db";
import * as DeliveryService from "../src/services/deliveryService";
import { RootState } from "../src/store";
import { Customer, setLoading as setCustomerLoading, setCustomers } from "../src/store/slices/customerSlice";
import { addDeliveryToState, removeDeliveryFromState, setLoading as setDeliveryLoading, setSelectedDate, setTodayDeliveries, updateDeliveryInState } from "../src/store/slices/deliverySlice";

import { AntDesign } from "@expo/vector-icons";
import { CustomerCard } from "../src/components/CustomerCard";
import { ScreenLayout } from "../src/components/ScreenLayout";
import { SearchHeader } from "../src/components/SearchHeader";

// FlashList wrapper for type safety
const FlashList = OriginalFlashList as <T>(
  props: FlashListProps<T> & { ref?: React.Ref<any>; estimatedItemSize: number }
) => React.ReactElement;

export default function Dashboard() {
  const dispatch = useDispatch();
  const router = useRouter();

  const { customers, loading: customersLoading } = useSelector((state: RootState) => state.customers);
  const { todayDeliveries, loading: deliveriesLoading, selectedDate } = useSelector((state: RootState) => state.deliveries);

  const [activeTab, setActiveTab] = useState<'todo' | 'done'>('todo');
  const [searchQuery, setSearchQuery] = useState("");
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    const initialize = async () => {
      await initDB();
      loadData();
      setIsReady(true);
    };
    initialize();
  }, [selectedDate]);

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
    } finally {
      dispatch(setCustomerLoading(false));
      dispatch(setDeliveryLoading(false));
    }
  };

  // Filter customers based on search query
  const filteredCustomers = useMemo(() => {
    if (!searchQuery) return customers;
    const query = searchQuery.toLowerCase();
    return customers.filter(c =>
      c.name.toLowerCase().includes(query) ||
      c.mobile.includes(query)
    );
  }, [customers, searchQuery]);

  // Handle new delivery creation
  const handleSaveDelivery = async (data: { customerId: number, quantity: number, returned: number, payment: 'paid' | 'unpaid' }) => {
    try {
      const deliveryData = {
        customer_id: data.customerId,
        delivery_date: selectedDate,
        quantity: data.quantity,
        returned_quantity: data.returned,
        payment_status: data.payment
      };

      const id = await DeliveryService.addDelivery(deliveryData);
      dispatch(addDeliveryToState({ ...deliveryData, id }));
    } catch (error: any) {
      Alert.alert("Error", error.message || "Failed to save delivery");
    }
  };

  const handleUpdateDelivery = async (data: { deliveryId: number, quantity: number, returned: number, payment: 'paid' | 'unpaid' }) => {
    try {
      await DeliveryService.updateDelivery(data.deliveryId, data.quantity, data.returned, data.payment);
      const delivery = todayDeliveries.find(d => d.id === data.deliveryId);
      if (delivery) {
        dispatch(updateDeliveryInState({
          ...delivery,
          quantity: data.quantity,
          returned_quantity: data.returned,
          payment_status: data.payment
        }));
      }
    } catch (error: any) {
      console.error(error);
      Alert.alert("Error", "Failed to update delivery");
    }
  };

  const handleDeleteDelivery = async (deliveryId: number) => {
    try {
      await DeliveryService.deleteDelivery(deliveryId);
      dispatch(removeDeliveryFromState(deliveryId));
    } catch (error: any) {
      console.error(error);
      Alert.alert("Error", "Failed to delete delivery");
    }
  };

  const isToday = useMemo(() => {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const todayStr = `${year}-${month}-${day}`;
    return selectedDate === todayStr;
  }, [selectedDate]);

  const displayData = useMemo(() => {
    const todos = filteredCustomers.filter(c => !todayDeliveries.find(d => d.customer_id === c.id));
    const dones = filteredCustomers.filter(c => todayDeliveries.find(d => d.customer_id === c.id));
    return activeTab === 'todo' ? todos : dones;
  }, [filteredCustomers, todayDeliveries, activeTab]);

  // State to track currently expanded customer card
  const [expandedCustomerId, setExpandedCustomerId] = useState<number | null>(null);

  const renderItem = ({ item }: { item: Customer }) => {
    const delivery = todayDeliveries.find(d => d.customer_id === item.id);
    const isExpanded = expandedCustomerId === item.id;
    return (
      <CustomerCard
        customer={item}
        deliveryData={delivery}
        isToday={isToday}
        onSaveDelivery={handleSaveDelivery}
        onUpdateDelivery={handleUpdateDelivery}
        onDeleteDelivery={handleDeleteDelivery}
        onPress={(c) => router.push(`/customer/${c.id}` as any)}
        isExpanded={isExpanded}
        onToggleExpand={() => setExpandedCustomerId(isExpanded ? null : item.id)}
      />
    );
  };

  if (!isReady) {
    return (
      <View className="flex-1 justify-center items-center">
        <ActivityIndicator size="large" color="blue" />
      </View>
    );
  }

  return (
    <ScreenLayout noPadding>
      <SearchHeader
        searchQuery={searchQuery}
        onSearchChange={(text) => {
          if (text === "#6969") {
            setSearchQuery("");
            router.push("/dev-tools" as any);
            return;
          }
          setSearchQuery(text);
        }}
        selectedDate={selectedDate}
        onDateChange={(date) => dispatch(setSelectedDate(date))}
      />

      {/* Progress overview */}
      <View className="px-6 py-4 bg-blue-50/50 flex-row justify-between items-center border-b border-blue-100/50">
        <Text className="text-blue-800 font-semibold text-sm">
          {todayDeliveries.length} / {customers.length} Completed
        </Text>
        <Text className="text-blue-600/70 text-xs font-medium">
          {Math.round((todayDeliveries.length / (customers.length || 1)) * 100)}%
        </Text>
      </View>

      {/* Filter tabs (Todo / Done) */}
      <View className="flex-row mx-4 mt-4 mb-2 bg-gray-100 rounded-xl p-1">
        <TouchableOpacity
          onPress={() => setActiveTab('todo')}
          className={`flex-1 p-3 rounded-lg items-center ${activeTab === 'todo' ? 'bg-white shadow-sm' : ''}`}
        >
          <Text className={`font-semibold ${activeTab === 'todo' ? 'text-gray-900' : 'text-gray-400'}`}>
            {isToday ? 'Todo' : 'Not Delivered'}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => setActiveTab('done')}
          className={`flex-1 p-3 rounded-lg items-center ${activeTab === 'done' ? 'bg-emerald-500' : ''}`}
        >
          <Text className={`font-semibold ${activeTab === 'done' ? 'text-white' : 'text-gray-400'}`}>
            {isToday ? 'Done' : 'Delivered'}
          </Text>
        </TouchableOpacity>
      </View>

      <View className="flex-1 w-full bg-gray-50">
        <FlashList
          data={displayData}
          renderItem={renderItem}
          estimatedItemSize={140}
          keyExtractor={(item) => item.id.toString()}
          contentContainerStyle={{ paddingVertical: 16 }}
        />
      </View>

      {/* Floating Action Button */}
      <View className="absolute bottom-6 right-6">
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => router.push("/add-customer" as any)}
          className="w-16 h-16 bg-[#0088ff] rounded-full justify-center items-center shadow-lg"
        >
          <AntDesign name="user-add" size={24} color="white" />
        </TouchableOpacity>
      </View>
    </ScreenLayout>
  );
}
