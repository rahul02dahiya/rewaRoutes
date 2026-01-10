import React from 'react';
import { Text, TextInput, TextInputProps, View } from 'react-native';

interface InputProps extends TextInputProps {
    label: string;
    error?: string;
}

export const Input: React.FC<InputProps> = ({ label, error, style, ...props }) => {
    return (
        <View className="mb-4">
            <Text className="text-gray-700 font-medium mb-1.5 ml-1">{label}</Text>
            <View className={`bg-gray-50 border rounded-2xl px-4 py-3 ${error ? 'border-red-500' : 'border-gray-200'} focus:border-blue-500`}>
                <TextInput
                    className="text-gray-900 text-base"
                    placeholderTextColor="#9CA3AF"
                    {...props}
                />
            </View>
            {error ? <Text className="text-red-500 text-xs mt-1 ml-1">{error}</Text> : null}
        </View>
    );
};
