/* Icônes (Material) + logo provisoire (à remplacer par l'icône définitive). */
'use strict';
const ICONS = {
  expand_more: 'M16.59,8.59L12,13.17L7.41,8.59L6,10L12,16L18,10L16.59,8.59Z',
  anatomy: 'M3,3H9V5H5V9H3V3M15,3H21V9H19V5H15V3M3,15H5V19H9V21H3V15M19,15H21V21H15V19H19V15M12,8A4,4 0 1,1 12,16A4,4 0 1,1 12,8Z',
  data: 'M8,3A2,2 0 0,0 6,5V9A2,2 0 0,1 4,11H3V13H4A2,2 0 0,1 6,15V19A2,2 0 0,0 8,21H10V19H8V14A2,2 0 0,0 6,12A2,2 0 0,0 8,10V5H10V3M16,3A2,2 0 0,1 18,5V9A2,2 0 0,0 20,11H21V13H20A2,2 0 0,0 18,15V19A2,2 0 0,1 16,21H14V19H16V14A2,2 0 0,1 18,12A2,2 0 0,1 16,10V5H14V3H16Z',
  draw: 'M3,17.25V21H6.75L17.81,9.94L14.06,6.19L3,17.25M20.71,7.04C21.1,6.65 21.1,6 20.71,5.63L18.37,3.29C18,2.9 17.35,2.9 16.96,3.29L15.13,5.12L18.88,8.87L20.71,7.04Z',
  copy: 'M16,1H4C2.9,1,2,1.9,2,3V17H4V3H16V1ZM19,5H8C6.9,5,6,5.9,6,7V21C6,22.1,6.9,23,8,23H19C20.1,23,21,22.1,21,21V7C21,5.9,20.1,5,19,5ZM19,21H8V7H19V21Z',
  download: 'M5,20H19V18H5M19,9H15V3H9V9H5L12,16L19,9Z',
  collapse: 'M3,3H21A2,2 0 0,1 23,5V19A2,2 0 0,1 21,21H3A2,2 0 0,1 1,19V5A2,2 0 0,1 3,3M3,5V19H9V5H3Z',
  sync: 'M12,4V1L8,5L12,9V6C15.31,6,18,8.69,18,12C18,13.01,17.75,13.97,17.3,14.8L18.76,16.26C19.54,15.03,20,13.57,20,12C20,7.58,16.42,4,12,4ZM12,18C8.69,18,6,15.31,6,12C6,10.99,6.25,10.03,6.7,9.2L5.24,7.74C4.46,8.97,4,10.43,4,12C4,16.42,7.58,20,12,20V23L16,19L12,15V18Z',
};
function ic(name, cls) {
  return `<svg class="ic${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[name] || ''}"/></svg>`;
}
const LOGO = `<svg class="logo" viewBox="0 0 48 48" aria-hidden="true">
<rect x="8" y="12" width="28" height="24" rx="4" fill="none" stroke="#7A7390" stroke-width="2" stroke-dasharray="4 3"/>
<rect x="14" y="20" width="16" height="8" rx="2" fill="#FFF487"/>
<path d="M30 24 L38 16" stroke="#D6246E" stroke-width="2"/>
<circle cx="39" cy="13" r="6" fill="#D6246E"/>
<path d="M38 10h2v6h-2z" fill="#fff"/>
</svg>`;
export { ic, LOGO };
