import { useEffect, useRef, useState } from 'react';

function cameraError(error) {
  switch (error.name) {
    case 'NotAllowedError': return 'Camera access was denied. Allow it in your browser or use the studio backdrop.';
    case 'NotFoundError':
    case 'OverconstrainedError': return 'This camera is unavailable. Choose another camera or use the studio backdrop.';
    default: return 'The camera could not start. Choose another camera or use the studio backdrop.';
  }
}

export default function usePhotoCamera(active) {
  const videoRef = useRef(null);
  const [choice, setChoice] = useState('default');
  const [devices, setDevices] = useState([]);
  const [result, setResult] = useState(null);
  const media = navigator.mediaDevices;
  const supported = Boolean(media?.getUserMedia);
  const touchCamera = window.matchMedia('(any-pointer: coarse)').matches;

  useEffect(() => {
    setResult(null);
    if (!active || !supported || choice === 'studio') return;

    const video = videoRef.current;
    let stream;
    let track;
    let cancelled = false;

    function stop() {
      track?.removeEventListener('ended', handleEnd);
      stream?.getTracks().forEach((item) => item.stop());
      if (video.srcObject === stream) video.srcObject = null;
    }

    function handleEnd() {
      stop();
      setResult({ choice, message: 'The camera disconnected. Choose another camera or use the studio backdrop.' });
    }

    async function refreshDevices() {
      try {
        const found = await media.enumerateDevices();
        if (!cancelled) setDevices(found.filter(({ kind, deviceId }) => kind === 'videoinput' && deviceId));
      } catch {
        // The current camera can still work when device enumeration is unavailable.
      }
    }

    async function start() {
      let constraints = touchCamera ? { facingMode: { ideal: 'environment' } } : true;
      if (choice === 'front' || choice === 'back') {
        constraints = { facingMode: { exact: choice === 'front' ? 'user' : 'environment' } };
      } else if (choice.startsWith('device:')) {
        constraints = { deviceId: { exact: choice.slice('device:'.length) } };
      }
      try {
        stream = await media.getUserMedia({ audio: false, video: constraints });
        if (cancelled) { stop(); return; }
        track = stream.getVideoTracks()[0];
        video.srcObject = stream;
        await video.play();
        if (cancelled) return;
        const facing = track.getSettings().facingMode;
        track.addEventListener('ended', handleEnd);
        setResult({ choice, facing: facing ?? (choice === 'front' ? 'user' : undefined) });
      } catch (error) {
        stop();
        if (!cancelled) setResult({ choice, message: cameraError(error) });
      }
      if (!cancelled) refreshDevices();
    }

    media.addEventListener('devicechange', refreshDevices);
    start();
    return () => {
      cancelled = true;
      media.removeEventListener('devicechange', refreshDevices);
      stop();
    };
  }, [active, choice, media, supported, touchCamera]);

  const opening = active && supported && choice !== 'studio' && result?.choice !== choice;
  const live = active && choice !== 'studio' && result?.choice === choice && !result.message;
  let message = '';
  if (active && choice !== 'studio') {
    if (!supported) message = window.isSecureContext ? 'Camera access is unavailable in this browser.' : 'Camera access requires HTTPS.';
    else message = opening ? 'Opening camera…' : result?.message ?? '';
  }

  return {
    videoRef, choice, setChoice, devices, opening, live, message, supported,
    showFacing: touchCamera || Boolean(result?.facing) || choice === 'front' || choice === 'back',
    mirrored: live && result.facing === 'user',
  };
}
