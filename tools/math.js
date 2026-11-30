/* Pure coordinate and output-size helpers, shared with offline checks. */
((root) => {
  const clamp = value => Math.max(0, Math.min(1, value));
  function pointerPosition(clientX, clientY, rect) {
    return { x: clamp((clientX - rect.left) / Math.max(1, rect.width)), y: clamp((clientY - rect.top) / Math.max(1, rect.height)) };
  }
  function renderSize(width, height, density, longEdge = 0, maxEdge = 4096) {
    width = Math.max(1, width); height = Math.max(1, height);
    maxEdge = Math.max(2, 2 * Math.floor(maxEdge / 2));
    const factor = Math.min(longEdge > 0 ? longEdge / Math.max(width, height) : density, maxEdge / Math.max(width, height));
    // Even dimensions avoid encoder rounding; both axes use the same scale.
    return { width: Math.max(2, 2 * Math.round(width * factor / 2)), height: Math.max(2, 2 * Math.round(height * factor / 2)) };
  }
  const api = { clamp, pointerPosition, renderSize };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ToolsMath = api;
})(typeof window === 'object' ? window : {});
