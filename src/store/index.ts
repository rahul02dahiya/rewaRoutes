import { configureStore, createAction, createReducer } from "@reduxjs/toolkit";
import { blank, type Book } from "../register/model";
import { register } from "../register/db";
export const refreshed = createAction<{ book: Book; revision: number }>(
  "register/refreshed",
);
export const store = configureStore({
  reducer: createReducer({ book: blank(), revision: -1 }, (builder) => {
    builder.addCase(refreshed, (_, action) => action.payload);
  }),
});
export function reload() {
  const db = register();
  store.dispatch(refreshed({ book: db.load(), revision: db.rev() }));
}
export type RootState = ReturnType<typeof store.getState>;
