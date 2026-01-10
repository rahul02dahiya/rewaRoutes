import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { View, ViewProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

interface ScreenLayoutProps extends ViewProps {
    children: React.ReactNode;
    noPadding?: boolean;
}

export const ScreenLayout: React.FC<ScreenLayoutProps> = ({
    children,
    noPadding = false,
    className,
    ...props
}) => {
    return (
        <SafeAreaView className="flex-1 bg-gray-50" edges={['top', 'left', 'right', 'bottom']}>
            <StatusBar style="dark" />
            <View
                className={`flex-1 ${!noPadding ? 'px-4 pt-2' : ''} ${className}`}
                {...props}
            >
                {children}
            </View>
        </SafeAreaView>
    );
};
