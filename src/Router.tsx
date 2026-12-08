import { createBrowserRouter, Navigate, RouterProvider } from 'react-router-dom';
import { AuthPage } from './pages/Auth.page';
import { CommercialToolPage } from './pages/Commercial';
import { CompatibilityPage } from './pages/Compatibility.page';
import { ConnectPage } from './pages/Connect.page';
import { DebugPage } from './pages/Debug.page';
import { DevicesPage } from './pages/Devices.page';
import { FirmwareDifferencesPage } from './pages/FirmwareDifferences.page';
import { GuidePage } from './pages/Guide.page';
import { GuideCatalogPage } from './pages/GuideCatalog.page';
import { InputsPage } from './pages/Inputs.page';
import { LabelsPage } from './pages/Labels.page';
import { MatrixScannerPage } from './pages/MatrixScanner.page';
import { PeripheralsPage } from './pages/Peripherals.page';
import { SetupPage } from './pages/Setup.page';
import { SupportedHardwarePage } from './pages/SupportedHardware.page';

const router = createBrowserRouter([
  {
    path: '/',
    element: <ConnectPage />,
  },
  {
    // Getting Started now lives on the setup page; keep old links working
    path: '/getting-started',
    element: <Navigate to="/setup" replace />,
  },
  {
    path: '/guides',
    element: <GuideCatalogPage />,
  },
  {
    path: '/guides/:guideId',
    element: <GuidePage />,
  },
  {
    path: '/guide',
    element: <GuideCatalogPage />,
  },
  {
    path: '/supported-hardware',
    element: <SupportedHardwarePage />,
  },
  {
    path: '/hardware',
    element: <SupportedHardwarePage />,
  },
  {
    path: '/compatibility',
    element: <CompatibilityPage />,
  },
  {
    path: '/emulation-modes',
    element: <CompatibilityPage />,
  },
  {
    path: '/differences',
    element: <FirmwareDifferencesPage />,
  },
  {
    path: '/firmware-differences',
    element: <FirmwareDifferencesPage />,
  },
  {
    // How profiles work is now a step of the Using Santroller 2 guide
    path: '/profiles-explained',
    element: <Navigate to="/guides/using-santroller?step=order" replace />,
  },
  {
    // How Assignments Work is now a step of the Using Santroller 2 guide
    path: '/assignments',
    element: <Navigate to="/guides/using-santroller?step=assignments" replace />,
  },
  {
    path: '/devices',
    element: <DevicesPage />,
  },
  {
    path: '/peripherals',
    element: <PeripheralsPage />,
  },
  {
    path: '/profiles',
    element: <InputsPage />,
  },
  {
    path: '/debug',
    element: <DebugPage />,
  },
  {
    path: '/matrix-scanner',
    element: <MatrixScannerPage />,
  },
  {
    path: '/labels',
    element: <LabelsPage />,
  },
  {
    path: '/setup',
    element: <SetupPage />,
  },
  {
    path: '/commercial-tool',
    element: <CommercialToolPage />,
  },
  {
    path: '/github-oauth-callback',
    element: <AuthPage />,
  },
]);

export function Router() {
  return <RouterProvider router={router} />;
}
