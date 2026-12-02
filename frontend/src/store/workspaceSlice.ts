import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

export interface WorkspaceState {
  currentUser: string;
  toastMessage: string;
  toastSeverity: 'success' | 'error' | 'info' | 'warning';
}

const initialState: WorkspaceState = {
  currentUser: 'business.user',
  toastMessage: '',
  toastSeverity: 'success',
};

const workspaceSlice = createSlice({
  name: 'workspace',
  initialState,
  reducers: {
    setCurrentUser(state, action: PayloadAction<string>) {
      state.currentUser = action.payload;
    },
    showToast(
      state,
      action: PayloadAction<{
        message: string;
        severity?: 'success' | 'error' | 'info' | 'warning';
      }>,
    ) {
      state.toastMessage = action.payload.message;
      state.toastSeverity = action.payload.severity ?? 'success';
    },
    clearToast(state) {
      state.toastMessage = '';
    },
  },
});

export const { setCurrentUser, showToast, clearToast } = workspaceSlice.actions;
export default workspaceSlice.reducer;
