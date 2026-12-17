import React from 'react';
import { Provider } from 'react-redux';
import { store } from '../store.js';
import { AppErrorBoundary } from '../../shared/components/ui/AppErrorBoundary.jsx';
import { RealtimeProvider } from './RealtimeProvider.jsx';

export const AppProviders = ({ children }) => {
  return (
    <AppErrorBoundary>
      <Provider store={store}>
        <RealtimeProvider>
          {children}
        </RealtimeProvider>
      </Provider>
    </AppErrorBoundary>
  );
};

export default AppProviders;
