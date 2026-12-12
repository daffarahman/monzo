import React, { useLayoutEffect, useRef } from 'react';
import { Check } from 'lucide-react';
import BackButton from '../ui/BackButton.jsx';
import { readKit } from '../workbench/kit.js';
import KitBox from './KitBox.jsx';

function ModelDetail({ model, selected, headingRef, onSelect }) {
  const { credit } = model;
  return (
    <div className="collection-detail">
      <img className="detail-cover" src={model.cover} alt={`${model.name} box cover`}
        style={{ aspectRatio: model.coverAspect }} />
      <section className="model-info" aria-labelledby="collection-title">
        <h1 id="collection-title" tabIndex={-1} ref={headingRef}>{model.name}</h1>
        <p>{model.description}</p>
        <div className="model-actions">
          {credit && <div className="model-credits">
            <a href={credit.url} title={`Model by ${credit.author}, adapted for this kit`}>Model Credit</a>
            <a href={credit.licenseUrl}>{credit.license}</a>
          </div>}
          <button className="select-model" type="button" aria-disabled={selected}
            onClick={selected ? undefined : () => onSelect(model)}>
            {selected ? 'Already Selected' : 'Select This Model'}
          </button>
        </div>
      </section>
    </div>
  );
}

export default function Collections({ models, selected, detail, onNavigate, onSelect, onBack }) {
  const headingRef = useRef(null);

  useLayoutEffect(() => {
    window.scrollTo(0, 0);
    headingRef.current?.focus({ preventScroll: true });
  }, [detail]);

  function openModel(event) {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    onNavigate(event.currentTarget.href);
  }

  return (
    <main className="collections" aria-labelledby="collection-title">
      <header className="collections-header">
        <BackButton onClick={onBack} />
        {!detail && <h1 id="collection-title" tabIndex={-1} ref={headingRef}>My Collections</h1>}
      </header>
      {detail ? <ModelDetail model={detail} selected={detail.slug === selected.slug}
        headingRef={headingRef} onSelect={onSelect} /> : (
        <ul className="collection-grid">
          {models.map((model) => {
            const completed = readKit(model).fitted.length === model.partIds.length;
            return (
              <li key={model.slug}>
                <a className="collection-model" href={`/my-collections/${model.slug}`}
                  aria-label={completed ? `${model.name}, completed` : model.name} onClick={openModel}>
                  <KitBox model={model} />
                  {completed && <span className="collection-complete" title="Completed" aria-hidden="true">
                    <Check size={18} strokeWidth={3} />
                  </span>}
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
