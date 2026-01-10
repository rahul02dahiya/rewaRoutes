import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { Delivery } from '../../services/deliveryService';

interface DeliveryState {
    todayDeliveries: Delivery[];
    loading: boolean;
    error: string | null;
    selectedDate: string; // YYYY-MM-DD
}

// Generates current date string (YYYY-MM-DD)
const getTodayDate = () => {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
};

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
        updateDeliveryInState(state, action: PayloadAction<Delivery>) {
            const index = state.todayDeliveries.findIndex(d => d.id === action.payload.id);
            if (index !== -1) {
                state.todayDeliveries[index] = action.payload;
            }
        },
        setSelectedDate(state, action: PayloadAction<string>) {
            state.selectedDate = action.payload;
        },
        removeDeliveryFromState(state, action: PayloadAction<number>) {
            state.todayDeliveries = state.todayDeliveries.filter(d => d.id !== action.payload);
        }
    },
});

export const {
    setLoading,
    setError,
    setTodayDeliveries,
    addDeliveryToState,
    updateDeliveryInState,
    setSelectedDate,
    removeDeliveryFromState
} = deliverySlice.actions;

export default deliverySlice.reducer;
