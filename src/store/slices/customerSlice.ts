import { createSlice, PayloadAction } from '@reduxjs/toolkit';

export interface Customer {
    id: number;
    name: string;
    mobile: string;
    address?: string;
    frequency: string;
    quantity: number;
    price: number;
    custom_days?: string;
    start_date?: string;
    is_active: number; // 1 | 0
}

interface CustomerState {
    customers: Customer[];
    loading: boolean;
    error: string | null;
}

const initialState: CustomerState = {
    customers: [],
    loading: false,
    error: null,
};

const customerSlice = createSlice({
    name: 'customers',
    initialState,
    reducers: {
        setLoading(state, action: PayloadAction<boolean>) {
            state.loading = action.payload;
        },
        setError(state, action: PayloadAction<string | null>) {
            state.error = action.payload;
        },
        setCustomers(state, action: PayloadAction<Customer[]>) {
            state.customers = action.payload;
            state.loading = false;
            state.error = null;
        },
        addCustomerToState(state, action: PayloadAction<Customer>) {
            state.customers.push(action.payload);
        },
        updateCustomerInState(state, action: PayloadAction<Customer>) {
            const index = state.customers.findIndex(c => c.id === action.payload.id);
            if (index !== -1) {
                state.customers[index] = action.payload;
            }
        },
        removeCustomerFromState(state, action: PayloadAction<number>) {
            // For soft delete, we effectively remove it from the active list view
            state.customers = state.customers.filter(c => c.id !== action.payload);
        }
    },
});

export const {
    setLoading,
    setError,
    setCustomers,
    addCustomerToState,
    updateCustomerInState,
    removeCustomerFromState
} = customerSlice.actions;

export default customerSlice.reducer;
