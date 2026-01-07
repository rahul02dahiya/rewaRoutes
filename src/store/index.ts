import { configureStore } from '@reduxjs/toolkit';
import customerReducer from './slices/customerSlice';
import deliveryReducer from './slices/deliverySlice';

export const store = configureStore({
    reducer: {
        customers: customerReducer,
        deliveries: deliveryReducer,
    },
});


export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
