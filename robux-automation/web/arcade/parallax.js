// Small, local motion for the foreground illustration. Touch keeps native scrolling.
export function parallax(node) {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  function move(event) {
    if (event.pointerType === 'touch' || motion.matches) return;
    const rect = node.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width - 0.5;
    const y = (event.clientY - rect.top) / rect.height - 0.5;
    node.style.setProperty('--shift-x', x * 18 + 'px');
    node.style.setProperty('--shift-y', y * 12 + 'px');
  }
  function clear() {
    node.style.removeProperty('--shift-x');
    node.style.removeProperty('--shift-y');
  }
  node.addEventListener('pointermove', move);
  node.addEventListener('pointerleave', clear);
  motion.addEventListener('change', clear);
  return {
    destroy() {
      node.removeEventListener('pointermove', move);
      node.removeEventListener('pointerleave', clear);
      motion.removeEventListener('change', clear);
    }
  };
}
