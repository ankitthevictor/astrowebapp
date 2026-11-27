import React from 'react';
import {useAppStore} from '../store/useAppStore';
import {Icon} from './SvgSprites';

export const Toast: React.FC = () => {
  const {state} = useAppStore();

  return (
    <div className={`toast${state.toastVisible ? ' show' : ''}`} role="status" aria-live="polite">
      {state.toastMessage && (
        <>
          <Icon name="check" />
          <span>{state.toastMessage}</span>
        </>
      )}
    </div>
  );
};
