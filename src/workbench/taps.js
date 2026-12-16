// A canvas click can fire at the end of a pinch or a circular orbit that
// returned to its starting point. Measure the whole gesture instead.
export function listenForTaps(canvas, onTap, onReset) {
  let press;
  let empty;
  function down(event) {
    if (!event.isPrimary || event.button !== 0) {
      press = empty = null;
      return;
    }
    press = { id: event.pointerId, x: event.clientX, y: event.clientY, touch: event.pointerType === 'touch' };
  }
  function move(event) {
    if (press?.id !== event.pointerId) return;
    if (Math.hypot(event.clientX - press.x, event.clientY - press.y) > (press.touch ? 9 : 5)) press = empty = null;
  }
  function end(event) {
    move(event);
    if (press?.id !== event.pointerId) return;
    const { touch } = press;
    press = null;
    const { clientX: x, clientY: y, timeStamp: time } = event;
    if (onTap(x, y, touch)) empty = null;
    else if (empty && time - empty.time < 350 && Math.hypot(x - empty.x, y - empty.y) < 24) {
      onReset();
      empty = null;
    } else empty = { x, y, time };
  }
  function cancel() { press = empty = null; }
  const handlers = { pointerdown: down, pointermove: move, pointerup: end, pointercancel: cancel };
  for (const [name, handler] of Object.entries(handlers)) canvas.addEventListener(name, handler, true);
  return () => {
    for (const [name, handler] of Object.entries(handlers)) canvas.removeEventListener(name, handler, true);
  };
}
