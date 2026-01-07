import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { Delivery } from '../../services/deliveryService';

interface DeliveryState {
    todayDeliveries: Delivery[];
    loading: boolean;
    error: string | null;
    selectedDate: string; // YYYY-MM-DD
}

// Helper to get today's date in YYYY-MM-DD
const getTodayDate = () => new Date().toISOString().split('T')[0];

const initialState: DeliveryState = {
    todayDeliveries: [],
    loading: false,
    error: null,
    selectedDate: getTodayDate(),
};

const deliverySlice = createSlice({
    name: 'deliveries',
    initialState,
    reducers: {
        setLoading(state, action: PayloadAction<boolean>) {
            state.loading = action.payload;
        },
        setError(state, action: PayloadAction<string | null>) {
            state.error = action.payload;
        },
        setTodayDeliveries(state, action: PayloadAction<Delivery[]>) {
            state.todayDeliveries = action.payload;
            state.loading = false;
            state.error = null;
        },
        addDeliveryToState(state, action: PayloadAction<Delivery>) {
            state.todayDeliveries.push(action.payload);
        },
        setSelectedDate(state, action: PayloadAction<string>) {
            state.selectedDate = action.payload;
        },
        removeDeliveryFromState(state, action: PayloadAction<number>) { // By Delivery ID
            state.todayDeliveries = state.todayDeliveries.filter(d => d.id !== action.payload);
        }
    },
});

export const {
    setLoading,
    setError,
    setTodayDeliveries,
    addDeliveryToState,
    setSelectedDate,
    removeDeliveryFromState
} = deliverySlice.actions;

export default deliverySlice.reducer;
