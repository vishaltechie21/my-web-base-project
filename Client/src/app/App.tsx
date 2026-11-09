import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from '@core/auth/AuthProvider';
import { AuthorizationProvider } from '@core/auth/AuthorizationProvider';
import { PermissionProvider } from '@core/auth/PermissionProvider';
import { SocketProvider } from '@core/realtime/SocketProvider';
import { ErrorBoundary } from '@shared/components/ErrorBoundary';
import { FeatureProvider } from './providers/FeatureProvider';
import { ModuleProvider } from './providers/ModuleProvider';
import { FormProvider } from './providers/FormContext';
import { CallProvider } from './providers/CallContext';
import { ThemeProvider } from './providers/ThemeContext';
import AppRoutes from './routes';
import { Toaster } from 'sonner';
import './App.css';

export default function App() {
  return (
    <ThemeProvider>
      <ErrorBoundary>
        <BrowserRouter>
          <AuthProvider>
            <SocketProvider>
              <CallProvider>
                <AuthorizationProvider>
                  <PermissionProvider>
                    <FeatureProvider>
                      <FormProvider>
                        <ModuleProvider>
                          <AppRoutes />
                        </ModuleProvider>
                      </FormProvider>
                    </FeatureProvider>
                  </PermissionProvider>
                </AuthorizationProvider>
                <Toaster
                  position="top-right"
                  richColors
                  closeButton
                  expand={false}
                  offset={80}
                />
              </CallProvider>
            </SocketProvider>
          </AuthProvider>
        </BrowserRouter>
      </ErrorBoundary>
    </ThemeProvider>
  );
}
