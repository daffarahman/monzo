import React from 'react';

export default function KitBox({ model, angle = 14 }) {
  return (
    <div className="box-perspective" style={{ '--box-aspect': model.coverAspect, '--box-angle': angle + 'deg' }}>
      <div className="kit-box" aria-hidden="true">
        <div className="box-contact" />
        <div className="box-face box-front"><img src={model.cover} alt="" draggable={false} /></div>
        <div className="box-face box-back" />
        <div className="box-face box-left" />
        <div className="box-face box-right" />
        <div className="box-face box-top" />
        <div className="box-face box-bottom" />
      </div>
    </div>
  );
}
