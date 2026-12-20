import { Suspense, lazy } from 'react';

const App = lazy(() => import('./App.jsx'));
const CustomerDisplayView = lazy(() =>
  import('./components/dashboard/pos/CustomerDisplayView.jsx')
);
const PublicSelfOrderPage = lazy(() =>
  import('./components/dashboard/self-order/PublicSelfOrderPage.jsx')
);

function RootBootstrapFallback() {
  return (
    <div className="min-h-[100dvh] bg-[#FAFAFA] flex items-center justify-center p-6">
      <div className="bg-white border border-[#E5E5E5] rounded-2xl px-6 py-4 flex items-center gap-3 shadow-sm">
        <span className="w-8 h-8 rounded-xl bg-[#141414] text-[#F59E0B] font-extrabold text-xs flex items-center justify-center">
          S.
        </span>
        <div>
          <p className="text-xs font-extrabold text-[#141414]">Memuat Stocko...</p>
          <p className="text-[11px] text-[#52525B]">Menyiapkan antarmuka workspace</p>
        </div>
      </div>
    </div>
  );
}

export default function RootRouter() {
  const urlParams =
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const isCustomerDisplayRoute = urlParams?.get('display') === 'customer';
  const isPublicSelfOrderRoute = urlParams?.get('selforder') === '1';

  return (
    <Suspense fallback={<RootBootstrapFallback />}>
      {isCustomerDisplayRoute ? (
        <CustomerDisplayView
          initialCode={urlParams?.get('code') || ''}
          initialStoreName={urlParams?.get('store') || ''}
          initialOutletName={urlParams?.get('outlet') || ''}
        />
      ) : isPublicSelfOrderRoute ? (
        <PublicSelfOrderPage
          initialCode={urlParams?.get('code') || ''}
          initialTable={urlParams?.get('table') || ''}
          initialStoreName={urlParams?.get('store') || ''}
        />
      ) : (
        <App />
      )}
    </Suspense>
  );
}
