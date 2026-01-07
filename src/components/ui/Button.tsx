import React from 'react';
import { ActivityIndicator, Text, TouchableOpacity, TouchableOpacityProps } from 'react-native';

interface ButtonProps extends TouchableOpacityProps {
    title: string;
    variant?: 'primary' | 'secondary' | 'outline' | 'danger';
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
    const getBackgroundColor = () => {
        switch (variant) {
            case 'primary': return 'bg-blue-600';
            case 'secondary': return 'bg-purple-600';
            case 'danger': return 'bg-red-500';
            case 'outline': return 'bg-transparent border border-blue-600';
            default: return 'bg-blue-600';
        }
    };

    const getTextColor = () => {
        if (variant === 'outline') return 'text-blue-600';
        return 'text-white';
    };

    return (
        <TouchableOpacity
            className={`w-full py-4 rounded-xl items-center justify-center shadow-sm active:opacity-90 ${getBackgroundColor()} ${disabled || loading ? 'opacity-50' : ''} ${className}`}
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
