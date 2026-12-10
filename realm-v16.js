import {installControls} from './controls.js';
const style=document.createElement('link');style.rel='stylesheet';style.href='/settings.css';document.head.append(style);
installControls();
await import('./realm-v13.js');
