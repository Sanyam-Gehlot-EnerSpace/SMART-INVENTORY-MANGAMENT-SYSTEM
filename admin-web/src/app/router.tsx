import { createBrowserRouter } from 'react-router-dom';
import { AppShell } from './shell';

export const router = createBrowserRouter([
  {
    path: '/',
    element: <AppShell />,
    children: [
      {
        index: true,
        element: <p className="text-sm text-slate-600">Admin web shell ready.</p>,
      },
    ],
  },
]);
