import React, {useEffect, useRef} from 'react';
import {BottomTabs} from './components/BottomTabs';
import {ErrorBoundary} from './components/ErrorBoundary';
import {OfflineIndicator} from './components/PWAInstallButton';
import {Sidebar} from './components/Sidebar';
import {SvgSprites} from './components/SvgSprites';
import {Toast} from './components/Toast';
import {BirthChartOverlay} from './components/overlays/BirthChartOverlay';
import {CallOverlay} from './components/overlays/CallOverlay';
import {DecisionSessionOverlay} from './components/overlays/DecisionSessionOverlay';
import {HowAdviceMadeOverlay} from './components/overlays/HowAdviceMadeOverlay';
import {PaymentSheet} from './components/overlays/PaymentSheet';
import {ProfileOverlay} from './components/overlays/ProfileOverlay';
import {ReportOverlay} from './components/overlays/ReportOverlay';
import {RetreatOverlay} from './components/overlays/RetreatOverlay';
import {TodayNoteOverlay} from './components/overlays/TodayNoteOverlay';
import {ConsoleSidebarShell} from './components/console/ConsoleLayout';
import {AboutScreen} from './components/screens/AboutScreen';
import {AdminChartPage} from './components/screens/AdminChartPage';
import {AdminContentPage} from './components/screens/AdminContentPage';
import {ConsentScreen} from './components/screens/ConsentScreen';
import {ConsoleCallsPage} from './components/screens/ConsoleCallsPage';
import {ConsoleClientsPage} from './components/screens/ConsoleClientsPage';
import {ConsoleDashboardPage} from './components/screens/ConsoleDashboardPage';
import {ConsoleHomePage} from './components/screens/ConsoleHomePage';
import {ConsoleSafetyLabPage} from './components/screens/ConsoleSafetyLabPage';
import {ConsoleWhatsappPage} from './components/screens/ConsoleWhatsappPage';
import {ContextScreen} from './components/screens/ContextScreen';
import {GuideReviewConsolePage} from './components/screens/GuideReviewConsolePage';
import {PhoneLoginScreen} from './components/screens/PhoneLoginScreen';
import {PreparingScreen} from './components/screens/PreparingScreen';
import {SituationScreen} from './components/screens/SituationScreen';
import {WelcomeScreen} from './components/screens/WelcomeScreen';
import {AskTab} from './components/tabs/AskTab';
import {GuideTab} from './components/tabs/GuideTab';
import {HomeTab} from './components/tabs/HomeTab';
import {PlanTab} from './components/tabs/PlanTab';
import {ServicesTab} from './components/tabs/ServicesTab';
import {AppStoreProvider, useAppStore} from './store/useAppStore';
import type {ReportKey} from './types/divtara';

const AppShell: React.FC = () => {
  const {state} = useAppStore();
  const viewRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (viewRef.current) {
      viewRef.current.scrollTop = 0;
    }
  }, [state.screen, state.tab]);

  const renderMainContent = () => {
    if (!state.authReady) {
      return (
        <div className="flow flow-step flow-prep">
          <div className="flow-prep-inner">
            <div className="spin" style={{width: '44px', height: '44px'}} />
            <p className="cs" style={{marginTop: '12px'}}>
              Loading your space…
            </p>
          </div>
        </div>
      );
    }

    switch (state.screen) {
      case 'welcome':
        return <WelcomeScreen />;
      case 'phone':
        return <PhoneLoginScreen />;
      case 'consent':
        return <ConsentScreen />;
      case 'about':
        return <AboutScreen />;
      case 'situation':
        return <SituationScreen />;
      case 'context':
        return <ContextScreen />;
      case 'prep':
        return <PreparingScreen />;
      case 'app':
        switch (state.tab) {
          case 'home':
            return <HomeTab />;
          case 'ask':
            return <AskTab />;
          case 'plan':
            return <PlanTab />;
          case 'guide':
            return <GuideTab />;
          case 'more':
            return <ServicesTab />;
        }
    }
  };

  const renderOverlayContent = () => {
    if (!state.overlay) return null;
    if (state.overlay.startsWith('report:')) {
      const key = state.overlay.split(':')[1] as ReportKey;
      return <ReportOverlay reportKey={key} />;
    }
    switch (state.overlay) {
      case 'chart':
        return <BirthChartOverlay />;
      case 'today':
        return <TodayNoteOverlay />;
      case 'profile':
        return <ProfileOverlay />;
      case 'engine':
        return <HowAdviceMadeOverlay />;
      case 'session':
        return <DecisionSessionOverlay />;
      case 'retreat':
        return <RetreatOverlay />;
      case 'call':
        return <CallOverlay />;
      default:
        return null;
    }
  };

  return (
    <>
      <SvgSprites />
      <div className="app" data-mode={state.screen === 'app' ? 'app' : 'flow'}>
        <Sidebar />
        <main className="main">
          <div className="screen">
            <Toast />
            <div
              ref={viewRef}
              key={`${state.screen}-${state.tab}`}
              className={`view fade${state.screen === 'app' ? '' : ' notab'}`}
            >
              {renderMainContent()}
            </div>
            <BottomTabs />
            <div className={`overlay${state.overlay ? ' on' : ''}`}>
              {renderOverlayContent()}
            </div>
            <PaymentSheet />
            <OfflineIndicator />
          </div>
        </main>
      </div>
    </>
  );
};

export default function App() {
  const pathname =
    typeof window !== 'undefined' ? window.location.pathname.replace(/\/+$/, '') : '';

  if (pathname === '/admin/chart') {
    return (
      <ErrorBoundary>
        <AdminChartPage />
      </ErrorBoundary>
    );
  }

  if (pathname === '/admin/content') {
    return (
      <ErrorBoundary>
        <ConsoleSidebarShell activeNav="content">
          <AdminContentPage />
        </ConsoleSidebarShell>
      </ErrorBoundary>
    );
  }

  if (pathname === '/console') {
    return (
      <ErrorBoundary>
        <ConsoleHomePage />
      </ErrorBoundary>
    );
  }

  if (pathname === '/console/review') {
    return (
      <ErrorBoundary>
        <ConsoleSidebarShell activeNav="review">
          <GuideReviewConsolePage />
        </ConsoleSidebarShell>
      </ErrorBoundary>
    );
  }

  if (pathname === '/console/calls') {
    return (
      <ErrorBoundary>
        <ConsoleSidebarShell activeNav="calls">
          <ConsoleCallsPage />
        </ConsoleSidebarShell>
      </ErrorBoundary>
    );
  }

  if (pathname === '/console/whatsapp') {
    return (
      <ErrorBoundary>
        <ConsoleSidebarShell activeNav="whatsapp">
          <ConsoleWhatsappPage />
        </ConsoleSidebarShell>
      </ErrorBoundary>
    );
  }

  if (pathname === '/console/clients') {
    return (
      <ErrorBoundary>
        <ConsoleClientsPage />
      </ErrorBoundary>
    );
  }

  if (pathname.startsWith('/console/clients/')) {
    const clientUid = decodeURIComponent(pathname.slice('/console/clients/'.length));
    return (
      <ErrorBoundary>
        <ConsoleClientsPage initialUid={clientUid} />
      </ErrorBoundary>
    );
  }

  if (pathname === '/console/safety') {
    return (
      <ErrorBoundary>
        <ConsoleSafetyLabPage />
      </ErrorBoundary>
    );
  }

  if (pathname === '/console/dashboard') {
    return (
      <ErrorBoundary>
        <ConsoleDashboardPage />
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <AppStoreProvider>
        <AppShell />
      </AppStoreProvider>
    </ErrorBoundary>
  );
}
