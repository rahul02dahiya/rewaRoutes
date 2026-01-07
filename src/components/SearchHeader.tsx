import dayjs from 'dayjs';
import React from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
// import { Ionicons } from '@expo/vector-icons'; // Assuming vector icons are available, if not use text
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
        onDateChange(currentDate.add(1, 'day').format('YYYY-MM-DD'));
    };

    return (
        <View className="bg-white px-4 py-3 border-b border-gray-200">
            {/* Search Bar */}
            <View className="bg-gray-100 rounded-lg flex-row items-center px-3 h-12 mb-3">
                <Text className="text-gray-400 mr-2">🔍</Text>
                <TextInput
                    className="flex-1 text-base text-gray-900 ml-2"
                    placeholder="Search customer..."
                    value={searchQuery}
                    onChangeText={onSearchChange}
                    placeholderTextColor={COLORS.textSecondary}
                />
            </View>

            {/* Date Navigation */}
            <View className="flex-row items-center justify-between">
                <TouchableOpacity
                    onPress={handlePrev}
                    className="w-10 h-10 rounded-full bg-gray-50 items-center justify-center border border-gray-200"
                >
                    <Text className="text-gray-600 font-bold text-lg">{'<'}</Text>
                </TouchableOpacity>

                <View className="items-center">
                    <Text className="text-lg font-bold text-gray-900">
                        {isToday ? 'Today' : currentDate.format('MMM DD, YYYY')}
                    </Text>
                    <Text className="text-xs text-gray-400">
                        {currentDate.format('dddd')}
                    </Text>
                </View>

                <TouchableOpacity
                    onPress={handleNext}
                    className="w-10 h-10 rounded-full bg-gray-50 items-center justify-center border border-gray-200"
                >
                    <Text className="text-gray-600 font-bold text-lg">{'>'}</Text>
                </TouchableOpacity>
            </View>
        </View>
    );
};
