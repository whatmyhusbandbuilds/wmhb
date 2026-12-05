"use strict";
/* wmhb app: what has to run before the page is drawn. Version 43 moved it out of index.html, whose Content-Security-Policy
   allows no inline script. A copy of the data is on this device: the app opens from it (app.js), so no "Loading your bookings"
   while it starts. */
try { if (localStorage.getItem("wmhb2.copy") && !/[?&]demo\b/.test(location.search)) document.documentElement.classList.add("hascopy"); } catch (e) {}
