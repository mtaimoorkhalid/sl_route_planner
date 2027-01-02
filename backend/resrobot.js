const axios = require('axios');
const { toMs, dateOf, timeOf, MIN } = require('./planner');

// The free key allows 45 calls a minute
const CALLS_PER_MINUTE = 40;
const calls = [];
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

const waitForTurn = async () => {
  for (;;) {
    while (calls.length && Date.now() - calls[0] > MIN) calls.shift();
    if (calls.length < CALLS_PER_MINUTE) break;
    await sleep(MIN - (Date.now() - calls[0]) + 50);
  }
  calls.push(Date.now());
};

const get = async (path, params) => {
  await waitForTurn();
  const response = await axios.get(`https://api.resrobot.se/v2.1/${path}`, {
    params: { format: 'json', accessId: process.env.RESROBOT_API_KEY, ...params },
    timeout: 15000
  });
  return response.data;
};

const cleanStr = (str) => (str ? str.replace(/\s*\([^)]*\)/g, '').trim() : '');
const cleanVehicle = (str) => (str ? str.replace(/Länstrafik\s*-?\s*/gi, '').trim() : 'Transit');
const shortName = (place) => cleanStr(place.address.split(',')[0]);

const iconFor = (name) => {
  const n = name.toLowerCase();
  if (n.includes('buss')) return '🚌';
  if (n.includes('tunnelbana')) return '🚇';
  if (n.includes('pendeltåg') || n.includes('train') || n.includes('tåg')) return '🚆';
  if (n.includes('spårvagn') || n.includes('tram')) return '🚋';
  return '🚍';
};

const readTrip = (trip, from, to) => {
  const legs = [trip.LegList.Leg].flat();
  const boardings = [];
  const steps = [];
  let last = null;
  legs.forEach((leg, i) => {
    const depart = toMs(leg.Origin.date, leg.Origin.time);
    const arrive = toMs(leg.Destination.date, leg.Destination.time);
    if (last !== null && depart > last) {
      steps.push({ type: 'WAIT', icon: '⏳', instruction: `Wait for the next part, it leaves ${timeOf(depart)}`, duration: (depart - last) / MIN });
    }
    let origin = cleanStr(leg.Origin.name);
    let dest = cleanStr(leg.Destination.name);
    if (i === 0 && origin.includes(',')) origin = shortName(from);
    if (i === legs.length - 1 && dest.includes(',')) dest = shortName(to);

    const duration = (arrive - depart) / MIN;
    if (leg.type === 'WALK' || leg.type === 'TRSF') {
      steps.push({ type: 'WALK', icon: '🚶', instruction: `Walk from ${origin} to ${dest}`, duration });
    } else {
      const name = cleanVehicle(leg.name);
      const direction = cleanStr(leg.direction);
      boardings.push(depart);
      steps.push({ type: leg.type, icon: iconFor(name), duration,
        instruction: `${timeOf(depart)}: take ${name}${direction ? ' towards ' + direction : ''}. Get off at ${dest}.` });
    }
    last = arrive;
  });
  return { depart: toMs(legs[0].Origin.date, legs[0].Origin.time), arrive: last, boardings, steps };
};

const alreadyThere = (to, time) => ({
  depart: time, arrive: time, boardings: [],
  steps: [{ type: 'WALK', icon: '🚶', instruction: `Walk to ${shortName(to)}, it is very close`, duration: 0 }]
});

// The trip that arrives first, or null when there is none. Any other problem is thrown,
// so a failed call never looks like a fast trip.
const findTrip = async (from, to, time) => {
  const near = Math.abs(from.coords.lat - to.coords.lat) < 0.001 && Math.abs(from.coords.lon - to.coords.lon) < 0.001;
  if (near) return alreadyThere(to, time);
  let data;
  try {
    data = await get('trip', {
      originCoordLat: from.coords.lat, originCoordLong: from.coords.lon,
      destCoordLat: to.coords.lat, destCoordLong: to.coords.lon,
      date: dateOf(time), time: timeOf(time)
    });
  } catch (error) {
    data = error.response?.data;
    if (!data?.errorCode) throw new Error('The timetable service did not answer. Try again in a minute.');
  }
  if (data.errorCode === 'SVC_LOC_NEAR') return alreadyThere(to, time);
  if (data.errorCode === 'SVC_NO_RESULT') return null;
  if (data.errorCode) throw new Error(`The timetable service said no (${data.errorCode}).`);
  const trips = (data.Trip || []).map(t => readTrip(t, from, to)).filter(t => t.depart >= time);
  return trips.sort((a, b) => a.arrive - b.arrive)[0] || null;
};

const suggest = async (input) => {
  const data = await get('location.name', { input, maxNo: 5 });
  return (data.stopLocationOrCoordLocation || [])
    .map(l => l.StopLocation || l.CoordLocation)
    .filter(Boolean)
    .map(l => ({ name: l.name, lat: Number(l.lat), lon: Number(l.lon) }));
};

module.exports = { findTrip, readTrip, suggest };
