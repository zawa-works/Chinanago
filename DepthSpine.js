'use strict';

window.gardenEelDepthAngle = function gardenEelDepthAngle(along, lower, middle, tip) {
  function smoothStep(start, end) {
    const progress = Math.max(0, Math.min(1, (along - start) / (end - start)));
    return progress * progress * (3 - 2 * progress);
  }

  const bodyAngle = lower + (middle - lower) * smoothStep(.34, .76);
  const angle = bodyAngle + (tip - bodyAngle) * smoothStep(.68, 1);
  return Math.max(-1.49, Math.min(1.49, angle * smoothStep(0, .64)));
};
