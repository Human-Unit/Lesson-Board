import {installDockVisibility} from './dock-visibility.js';
import {installControls} from './controls.js';
import {installShortcuts} from './keyboard.js';
import {installStrokeSmoothing} from './stroke-smoothing.js';
import {installPhoneControls} from './phone.js';
import {initPrecisionPreferences} from './design-model.js';
import {installViewport} from './touch-controls.js';
installViewport();
initPrecisionPreferences();
const style=document.createElement('link');style.rel='stylesheet';style.href='/precision.css';document.head.append(style);
function stylesheet(name){
  const link=document.createElement('link');
  link.rel='stylesheet';link.href='/'+name+'.css';document.head.append(link)
}
stylesheet('settings');
const sharing={};
installControls(sharing);
installShortcuts();
stylesheet('toolbar');
installStrokeSmoothing();
const appearance=await import('./appearance.js');
sharing.viewport=appearance.viewportSharing;
sharing.board=(await import('./board.js')).collaboration;
sharing.board.viewport=sharing.viewport;
await import('./pen-controls.js');
// Move the consolidated tokens to the end of the author stylesheet order.
document.head.append(style);

stylesheet('lesson-tools');
if(!document.documentElement.hasAttribute('data-classroom')&&'serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});

stylesheet('tool-palette');
const mobileStyle=document.querySelector('link[href="/mobile.css"]');if(mobileStyle)document.head.append(mobileStyle);
stylesheet('classroom');
stylesheet('interface-motion');
stylesheet('lesson-pages');
stylesheet('edge');
installPhoneControls();

installDockVisibility();
