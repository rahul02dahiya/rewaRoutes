import { Ionicons } from '@expo/vector-icons';
import dayjs from 'dayjs';
import React from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import { COLORS } from '../constants/theme';

interface SearchHeaderProps {
    searchQuery: string;
    onSearchChange: (text: string) => void;
    selectedDate: string;
    onDateChange: (date: string) => void;
}

export const SearchHeader: React.FC<SearchHeaderProps> = ({
    searchQuery,
    onSearchChange,
    selectedDate,
    onDateChange
}) => {
    const currentDate = dayjs(selectedDate);
    const isToday = currentDate.isSame(dayjs(), 'day');

    const handlePrev = () => {
        onDateChange(currentDate.subtract(1, 'day').format('YYYY-MM-DD'));
    };

    const handleNext = () => {
        const nextDate = currentDate.add(1, 'day');
        if (nextDate.isAfter(dayjs(), 'day')) return;
        onDateChange(nextDate.format('YYYY-MM-DD'));
    };

    return (
        <View className="px-6 pt-12 pb-4 bg-white z-10 shadow-sm border-b border-gray-100">
            <View className="flex-row justify-between items-center mb-6">
                <Text className="text-3xl font-extrabold text-slate-900 tracking-tight">Deliveries</Text>

                <View className="flex-row items-center bg-gray-50 rounded-full px-1 py-1 border border-gray-200">
                    <TouchableOpacity onPress={handlePrev} className="p-2 bg-white rounded-full shadow-sm">
                        <Ionicons name="chevron-back" size={18} color={COLORS.primary} />
                    </TouchableOpacity>
                    <Text className="text-sm font-semibold text-gray-700 mx-1 min-w-[100px] text-center">
                        {isToday ? "Today" : currentDate.format("D MMM, YYYY")}
                    </Text>
                    <TouchableOpacity
                        onPress={handleNext}
                        disabled={isToday}
                        className={`p-2 bg-white rounded-full shadow-sm ${isToday ? 'opacity-50' : ''}`}
                    >
                        <Ionicons name="chevron-forward" size={18} color={isToday ? COLORS.textSecondary : COLORS.primary} />
                    </TouchableOpacity>
                </View>
            </View>

            <View className="flex-row items-center bg-gray-50 rounded-2xl px-4 py-1 border border-gray-200">
                <Ionicons name="search" size={20} color={COLORS.textSecondary} />
                <TextInput
                    className="flex-1 ml-3 text-base text-gray-900"
                    placeholder="Search customers..."
                    placeholderTextColor={COLORS.textSecondary}
                    value={searchQuery}
                    onChangeText={onSearchChange}
                />
            </View>
        </View>
    );
};
