// Counts the days left until PEP East starts on April 13, 2027.
const days = Math.ceil((new Date('2027-04-13T00:00:00-04:00') - Date.now()) / 864e5);
document.querySelectorAll('[data-days]').forEach(el => { el.textContent = Math.max(days, 0); });
