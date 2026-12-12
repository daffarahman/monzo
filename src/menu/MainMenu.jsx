import React, { useRef, useState } from 'react';
import { LibraryBig, Wrench } from 'lucide-react';
import logo from '../assets/logo.svg';
import IconButton from '../ui/IconButton.jsx';
import KitBox from './KitBox.jsx';

const initialAngle = 19;
const wrapAngle = (degrees) => ((degrees % 360) + 360) % 360;

function Turntable({ model }) {
  const [angle, setAngle] = useState(initialAngle);
  const drag = useRef(null);

  function start(event) {
    if (!event.isPrimary || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { id: event.pointerId, x: event.clientX, angle };
  }

  function rotate(event) {
    if (event.pointerId !== drag.current?.id) return;
    const width = event.currentTarget.clientWidth;
    setAngle(wrapAngle(drag.current.angle + (event.clientX - drag.current.x) * 240 / width));
  }

  function keyRotate(event) {
    const step = event.shiftKey ? 45 : 10;
    switch (event.key) {
      case 'ArrowLeft':
      case 'ArrowDown': setAngle(wrapAngle(angle - step)); break;
      case 'ArrowRight':
      case 'ArrowUp': setAngle(wrapAngle(angle + step)); break;
      case 'Home': setAngle(0); break;
      case 'End': setAngle(359); break;
      default: return;
    }
    event.preventDefault();
  }

  return (
    <div className="turntable" role="slider" tabIndex={0} aria-label={'Rotate ' + model.name}
      aria-valuemin={0} aria-valuemax={359} aria-valuenow={Math.floor(angle)} aria-valuetext={Math.floor(angle) + '°'}
      onPointerDown={start} onPointerMove={rotate} onLostPointerCapture={() => { drag.current = null; }}
      onKeyDown={keyRotate}>
      <div className="baseplate" aria-hidden="true"
        style={{ '--shadow-width': .18 + .82 * Math.abs(Math.cos(angle * Math.PI / 180)) }}>
        <div className="baseplate-deck" />
      </div>
      <KitBox model={model} angle={angle} />
    </div>
  );
}

export default function MainMenu({ model, onCollections, onBuild }) {
  return (
    <main className="main-menu" aria-label="Main menu">
      <img className="game-logo" src={logo} alt="Kito" width={1012} height={366} draggable={false} />
      <section className="model-showcase" aria-label={model.name}>
        <div className="wrap menu-layout">
          <div className="menu-display"><Turntable model={model} /></div>
          <nav className="menu-actions" aria-label="Main menu">
            <IconButton icon={LibraryBig} label="My Collections" showLabel onClick={onCollections} />
            <IconButton icon={Wrench} label="Build" showLabel onClick={onBuild} />
          </nav>
        </div>
      </section>
    </main>
  );
}
