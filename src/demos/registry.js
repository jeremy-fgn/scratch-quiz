export const DEMO_REGISTRY = {
  'demo-control-thwomp-slam': () => import('./control/thwomp-slam.js'),
  'demo-motion-homing-missile': () => import('./motion/homing-missile.js'),
  'demo-motion-left-right-patrol': () => import('./motion/left-right-patrol.js'),
  'demo-looks-power-up-growth': () => import('./looks/power-up-growth.js'),
  'demo-sound-rising-pitch': () => import('./sound/rising-pitch.js'),
  'demo-events-game-over-broadcast': () => import('./events/game-over-broadcast.js'),
  'demo-control-bullet-bill': () => import('./control/bullet-bill.js'),
  'demo-sensing-aiming-reticle': () => import('./sensing/aiming-reticle.js'),
  'demo-operators-lootbox-drops': () => import('./operators/lootbox-drops.js'),
  'demo-variables-velocity-gravity': () => import('./variables/velocity-gravity.js'),
};

export function getAvailableDemoIds() {
  return new Set(Object.keys(DEMO_REGISTRY));
}

export async function loadDemoModule(demoId) {
  if (!demoId || !Object.prototype.hasOwnProperty.call(DEMO_REGISTRY, demoId)) {
    return null;
  }

  const loader = DEMO_REGISTRY[demoId];
  if (typeof loader === 'function') {
    return await loader();
  }
  if (typeof loader === 'string') {
    return await import(loader);
  }
  return null;
}
