import React from 'react';
import { Text, TextInput, TextInputProps, View } from 'react-native';
import { COLORS } from '../../constants/theme';

interface InputProps extends TextInputProps {
    label: string;
    error?: string;
}

export const Input: React.FC<InputProps> = ({ label, error, style, ...props }) => {
    return (
        <View className="mb-4">
            <Text className="text-gray-700 font-medium mb-1.5 ml-1">{label}</Text>
            <TextInput
                placeholderTextColor={COLORS.textSecondary}
                className={`w-full bg-white border rounded-xl px-4 py-3 text-base text-gray-900 ${error ? 'border-red-500' : 'border-gray-200 focus:border-blue-500'
                    }`}
                style={[{ elevation: 1 }, style]}
                {...props}
            />
            {error && <Text className="text-red-500 text-sm mt-1 ml-1">{error}</Text>}
        </View>
    );
};
