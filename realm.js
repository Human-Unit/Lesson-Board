import {initPrecisionPreferences} from './design-model.js';
initPrecisionPreferences();
const style=document.createElement('link');style.rel='stylesheet';style.href='/precision.css';document.head.append(style);
await import('./realm-v16.js');
// Move the consolidated tokens to the end of the author stylesheet order.
document.head.append(style);
