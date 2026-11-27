import React, {useState} from 'react';
import {BRAND_NAME} from '../../config/brand';
import {useOnlineStatus, usePWAInstall} from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'sidebar' | 'card';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({variant = 'sidebar'}) => {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => {
          void install();
        }}
        className={variant === 'sidebar' ? 'pwa-install' : 'btn soft'}
      >
        Install {BRAND_NAME} app
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={variant === 'sidebar' ? 'pwa-install' : 'btn soft'}
        >
          Install on iPhone
        </button>

        {showIOSGuide && (
          <div className="sheetw on" onClick={() => setShowIOSGuide(false)}>
            <div className="sheet" onClick={(e) => e.stopPropagation()}>
              <div className="grab" />
              <div className="ct" style={{fontSize: '17px'}}>
                Install {BRAND_NAME}
              </div>
              <p className="cs" style={{marginTop: '10px', color: 'var(--ink)'}}>
                1. Tap the <b>Share</b> button in Safari.
                <br />
                2. Scroll down and tap <b>Add to Home Screen</b>.
              </p>
              <button
                type="button"
                className="btn"
                style={{marginTop: '14px'}}
                onClick={() => setShowIOSGuide(false)}
              >
                Close
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      style={{
        position: 'fixed',
        bottom: '84px',
        left: '16px',
        zIndex: 80,
        background: 'var(--gold)',
        color: 'var(--ink)',
        padding: '8px 14px',
        borderRadius: '99px',
        fontSize: '12px',
        fontWeight: 600,
        boxShadow: '0 4px 16px rgba(28, 31, 77, 0.25)',
      }}
    >
      Offline mode
    </div>
  );
};
