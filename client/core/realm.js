import { installDockVisibility } from '../ui/dock-visibility.js';
import { installControls } from '../ui/controls.js';
import { installShortcuts } from '../ui/keyboard.js';
import { installStrokeSmoothing } from '../rendering/stroke-smoothing.js';
import { installPhoneControls } from '../ui/phone.js';
import { initPrecisionPreferences } from '../ui/design-model.js';
import { installViewport } from '../ui/touch-controls.js';
installViewport();
initPrecisionPreferences();
const sharing = {};
installControls(sharing);
installShortcuts();

installStrokeSmoothing();
const appearance = await import('../ui/appearance.js');
sharing.viewport = appearance.viewportSharing;
sharing.board = (await import('./board.js')).collaboration;
sharing.board.viewport = sharing.viewport;
await import('../ui/pen-controls.js');
if (!document.documentElement.hasAttribute('data-classroom') && 'serviceWorker' in navigator)
  navigator.serviceWorker.register('/sw.js').catch(() => {});
installPhoneControls();

installDockVisibility();
