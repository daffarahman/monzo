import React, { useRef, useState } from 'react';
import { Box, LibraryBig, PackageOpen, RotateCcw, Wrench } from 'lucide-react';
import logo from '../assets/logo.svg';
import IconButton from '../ui/IconButton.jsx';
import KitBox from './KitBox.jsx';
import { readProgress } from '../workbench/kit.js';

const initialAngle = 19;
const wrapAngle = (degrees) => ((degrees % 360) + 360) % 360;

function Turntable({ model, table }) {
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
    <div ref={table} className="turntable" role="slider" tabIndex={0} aria-label={'Rotate ' + model.name}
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

export default function MainMenu({ item, onCollections, onBuild }) {
  const { model, kit, name, number } = item;
  const table = useRef(null);
  const { started, completed } = readProgress(model, kit);
  const label = completed ? 'View Model' : started ? 'Continue Building' : 'Open Box';
  function openBox() {
    const box = table.current.querySelector('.box-perspective');
    const rect = box.getBoundingClientRect();
    onBuild({
      angle: parseFloat(box.style.getPropertyValue('--box-angle')),
      x: rect.x + rect.width / 2, y: rect.y + rect.height / 2, width: rect.width,
    });
  }
  return (
    <main className="main-menu" aria-label="Main menu">
      <img className="game-logo" src={logo} alt="Kito" width={1012} height={366} draggable={false} />
      {started && <button type="button" className="replay-opening" onClick={openBox}>
        <RotateCcw size={16} /> Replay opening
      </button>}
      <section className="model-showcase" aria-label={model.name}>
        <div className="wrap menu-layout">
          <div className="menu-display">
            <Turntable key={item.id} model={model} table={table} />
            {(name || number > 1) && <span className="menu-copy">{name || model.name} · #{number}</span>}
          </div>
          <nav className="menu-actions" aria-label="Main menu">
            <IconButton icon={LibraryBig} label="My Collections" showLabel onClick={onCollections} />
            <IconButton icon={completed ? Box : started ? Wrench : PackageOpen} label={label} showLabel
              onClick={started ? () => onBuild() : openBox} />
          </nav>
        </div>
      </section>
    </main>
  );
}
