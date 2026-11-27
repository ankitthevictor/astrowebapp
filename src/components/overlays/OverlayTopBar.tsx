import React from 'react';
import {useAppStore} from '../../store/useAppStore';
import {Icon} from '../SvgSprites';

interface OverlayTopBarProps {
  title: string;
  right?: React.ReactNode;
}

export const OverlayTopBar: React.FC<OverlayTopBarProps> = ({title, right}) => {
  const {closeOverlay} = useAppStore();

  return (
    <div className="ovtop">
      <button type="button" className="back" onClick={closeOverlay}>
        <Icon name="back" />
        Back
      </button>
      <b style={{fontSize: '15px'}}>{title}</b>
      <span style={{width: '60px', textAlign: 'right'}}>{right ?? null}</span>
    </div>
  );
};
