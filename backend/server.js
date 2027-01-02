require('dotenv').config({ quiet: true });
const express = require('express');
const cors = require('cors');
const axios = require('axios');
const { planRoute, timeOf, MIN, MAX_PLACES } = require('./planner');
const { findTrip, suggest } = require('./resrobot');

const app = express();
app.use(express.json());
app.use(cors());

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));
const nominatim = (path, params) => axios.get(`https://nominatim.openstreetmap.org/${path}`, {
  params: { ...params, format: 'json' },
  headers: { 'User-Agent': 'SL-Route-Planner-App/1.0' },
  timeout: 15000
});

const hasCoords = (c) => c && Number.isFinite(c.lat) && Number.isFinite(c.lon);

// Uses the coordinates from the suggestion when there are any. OpenStreetMap allows one search a second.
const locate = async (place) => {
  if (hasCoords(place.coords)) return place.coords;
  await sleep(1000);
  const { data } = await nominatim('search', { q: place.address, limit: 1, countrycodes: 'se' });
  return data[0] ? { lat: parseFloat(data[0].lat), lon: parseFloat(data[0].lon) } : null;
};

const checkInput = ({ homeAddress, departureTime, destinations, ticketMinutes }) => {
  if (!homeAddress) return 'Write where you start.';
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(departureTime || '')) return 'Choose a departure time.';
  if (!Array.isArray(destinations) || !destinations.length) return 'Add at least one place.';
  if (destinations.length > MAX_PLACES) return `You can add up to ${MAX_PLACES} places.`;
  if (destinations.some(d => !d?.address)) return 'Write an address for every place.';
  if (destinations.some(d => !(d.timeSpentMinutes >= 0 && d.timeSpentMinutes <= 1440))) return 'The minutes at a place must be between 0 and 1440.';
  if (ticketMinutes != null && !(ticketMinutes >= 1 && ticketMinutes <= 1440)) return 'The ticket time must be between 1 and 1440 minutes.';
  return null;
};

app.get('/api/reverse-geocode', async (req, res) => {
  try {
    const { lat, lon } = req.query;
    const { data } = await nominatim('reverse', { lat, lon });
    const a = data.address;
    const street = [a.road, a.house_number].filter(Boolean).join(' ');
    res.json({ address: [street, a.city || a.town].filter(Boolean).join(', ') });
  } catch {
    res.status(500).json({ error: 'Failed to reverse geocode' });
  }
});

app.get('/api/autocomplete', async (req, res) => {
  try {
    const { q } = req.query;
    res.json({ suggestions: !q || q.length < 3 ? [] : await suggest(q) });
  } catch (error) {
    console.error('Autocomplete Error:', error.message);
    res.status(500).json({ error: 'Failed to fetch suggestions' });
  }
});

app.post('/api/calculate-route', async (req, res) => {
  const problem = checkInput(req.body || {});
  if (problem) return res.status(400).json({ error: problem });
  const { homeAddress, homeCoords, departureTime, isRoundTrip, destinations, ticketMinutes } = req.body;
  try {
    const all = [{ address: homeAddress, coords: homeCoords, timeSpentMinutes: 0 }, ...destinations]
      .map((p, id) => ({ ...p, id }));
    for (const place of all) {
      place.coords = await locate(place);
      if (!place.coords) return res.status(400).json({ error: `Could not find "${place.address}". Pick it from the list or write it in another way.` });
    }
    const [start, ...places] = all;
    const startTime = Date.parse(`${departureTime.slice(0, 16)}:00Z`);
    const route = await planRoute({ start, places, startTime, isRoundTrip, ticketMinutes, findTrip });
    if (!route) return res.status(404).json({ error: 'No journey found between these places at this time.' });

    const itinerary = route.legs.map(({ from, to, leave, trip }) => ({
      from: from.address,
      to: to.address,
      departTime: timeOf(trip.depart),
      arriveTime: timeOf(trip.arrive),
      waitBefore: (trip.depart - leave) / MIN,
      transitDuration: (trip.arrive - trip.depart) / MIN,
      stayDuration: to.timeSpentMinutes,
      steps: trip.steps
    }));
    res.json({ status: 'success', bestRoute: {
      itinerary,
      totalTripDuration: (route.end - startTime) / MIN,
      totalTransitMinutes: itinerary.reduce((sum, leg) => sum + leg.transitDuration, 0),
      ticketMinutes: ticketMinutes ?? null,
      tickets: route.tickets
    } });
  } catch (error) {
    console.error('Route Error:', error.message);
    res.status(502).json({ error: error.isAxiosError ? 'The address search did not answer. Try again in a minute.' : error.message });
  }
});

const PORT = process.env.PORT || 5000;
if (require.main === module) app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
module.exports = app;
