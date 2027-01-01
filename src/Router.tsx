import { createBrowserRouter, Navigate, Outlet, RouterProvider } from 'react-router-dom';
import { Layout } from './components/Layout/Layout';
import { AddProfilePage } from './pages/AddProfile.page';
import { AuthPage } from './pages/Auth.page';
import { CommercialToolPage } from './pages/Commercial';
import { CompatibilityPage } from './pages/Compatibility.page';
import { ConnectPage } from './pages/Connect.page';
import { ControllerPage } from './pages/Controller.page';
import { DebugPage } from './pages/Debug.page';
import { DevicesPage } from './pages/Devices.page';
import { GuidePage } from './pages/Guide.page';
import { GuideCatalogPage } from './pages/GuideCatalog.page';
import { InputsPage } from './pages/Inputs.page';
import { LabelsPage } from './pages/Labels.page';
import { MatrixScannerPage } from './pages/MatrixScanner.page';
import { PeripheralsPage } from './pages/Peripherals.page';
import { SupportedHardwarePage } from './pages/SupportedHardware.page';

const router = createBrowserRouter([
  {
    // Shared by every page, so the header and sidebar stay put when moving between them
    element: (
      <Layout>
        <Outlet />
      </Layout>
    ),
    children: [
      {
        path: '/',
        element: <ConnectPage />,
      },
      {
        // Setting up a new controller now starts on the main page; keep old links working
        path: '/getting-started',
        element: <Navigate to="/" replace />,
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
        // What each controller type does is now part of the console it's for
        path: '/emulation-modes',
        element: <Navigate to="/compatibility" replace />,
      },
      {
        // What changed from Santroller 1 is now part of the Using Santroller 2 guide
        path: '/differences',
        element: <Navigate to="/guides/using-santroller?step=santroller1" replace />,
      },
      {
        path: '/firmware-differences',
        element: <Navigate to="/guides/using-santroller?step=santroller1" replace />,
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
        path: '/controller',
        element: <ControllerPage />,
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
        path: '/profiles/new',
        element: <AddProfilePage />,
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
        element: <Navigate to="/" replace />,
      },
      {
        path: '/commercial-tool',
        element: <CommercialToolPage />,
      },
      {
        path: '/github-oauth-callback',
        element: <AuthPage />,
      },
    ],
  },
]);

export function Router() {
  return <RouterProvider router={router} />;
}
