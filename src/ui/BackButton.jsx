import React from 'react';
import { ChevronLeft } from 'lucide-react';

export default function BackButton({ ref, onClick }) {
  return (
    <button ref={ref} type="button" className="mode-back" onClick={onClick}>
      <ChevronLeft aria-hidden="true" size={19} /> Back
    </button>
  );
}
