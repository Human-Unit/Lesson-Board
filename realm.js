import {installPhoneControls} from './phone.js';
import {initPrecisionPreferences} from './design-model.js';
import {installViewport} from './touch-controls.js';
installViewport();
initPrecisionPreferences();
const style=document.createElement('link');style.rel='stylesheet';style.href='/precision.css';document.head.append(style);
await import('./realm-v16.js');
// Move the consolidated tokens to the end of the author stylesheet order.
document.head.append(style);

const extrasStyle=document.createElement('link');extrasStyle.rel='stylesheet';extrasStyle.href='/lesson-tools.css';document.head.append(extrasStyle);

if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});

const paletteStyle=document.createElement('link');paletteStyle.rel='stylesheet';paletteStyle.href='/tool-palette.css';document.head.append(paletteStyle);

const mobileStyle=document.querySelector('link[href="/mobile.css"]');if(mobileStyle)document.head.append(mobileStyle);
const lessonStyle=document.createElement('link');lessonStyle.rel='stylesheet';lessonStyle.href='/classroom.css';document.head.append(lessonStyle);
installPhoneControls();
