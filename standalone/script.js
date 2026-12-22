// Counts down to PEP East (April 13-16, 2027). Without JavaScript, and after the race, the heading stays "PEP East 2027".
const count = document.querySelector('.countdown');
const days = Math.ceil((new Date('2027-04-13T00:00:00-04:00') - Date.now()) / 864e5);
if (count && days > 0) {
  count.querySelector('b').textContent = days;
  count.querySelector('span').textContent = days === 1 ? 'day to race day' : 'days to race day';
} else if (count && Date.now() < new Date('2027-04-17T00:00:00-04:00')) {
  count.querySelector('span').textContent = 'Race week';
}
