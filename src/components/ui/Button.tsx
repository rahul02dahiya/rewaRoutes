import React from 'react';
import { ActivityIndicator, Text, TouchableOpacity, TouchableOpacityProps } from 'react-native';

interface ButtonProps extends TouchableOpacityProps {
    title: string;
    variant?: 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost';
    loading?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
    title,
    variant = 'primary',
    loading = false,
    className,
    disabled,
    ...props
}) => {
    // Define base styles for the button
    const baseStyles = "py-4 rounded-2xl items-center justify-center shadow-sm active:opacity-90";

    // Define variant-specific background styles
    const variantBackgrounds = {
        primary: "bg-[#0066FF]", // New primary color
        secondary: "bg-purple-600",
        danger: "bg-red-500",
        outline: "bg-transparent border border-blue-600",
        ghost: "bg-transparent shadow-none",
    };

    // Define variant-specific text styles
    const variantTextColors = {
        primary: "text-white",
        secondary: "text-white",
        danger: "text-white",
        outline: "text-blue-600",
        ghost: "text-gray-500",
    };

    const getBackgroundColor = () => {
        return variantBackgrounds[variant] || variantBackgrounds.primary;
    };

    const getTextColor = () => {
        return variantTextColors[variant] || variantTextColors.primary;
    };

    return (
        <TouchableOpacity
            className={`w-full ${baseStyles} ${getBackgroundColor()} ${disabled || loading ? 'opacity-50' : ''} ${className}`}
            disabled={disabled || loading}
            {...props}
        >
            {loading ? (
                <ActivityIndicator color={variant === 'outline' ? '#2563EB' : 'white'} />
            ) : (
                <Text className={`font-semibold text-base ${getTextColor()}`}>
                    {title}
                </Text>
            )}
        </TouchableOpacity>
    );
};
