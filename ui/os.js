'use strict';
// Na Macu skróty w grze i w polach to Cmd, a przyciski okna są po lewej
const MAC = /Macintosh/.test(navigator.userAgent), CTRL = MAC ? 'Cmd' : 'Ctrl';
if (MAC) { document.documentElement.classList.add('mac'); addEventListener('DOMContentLoaded', () => { for (const e of document.querySelectorAll('[title],[placeholder]')) for (const a of ['title', 'placeholder']) if (/Ctrl\+[ACV]/.test(e.getAttribute(a) || '')) e.setAttribute(a, e.getAttribute(a).replace(/Ctrl\+([ACV])/g, 'Cmd+$1')); }); }
