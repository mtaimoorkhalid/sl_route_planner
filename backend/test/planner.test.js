const test = require('node:test');
const assert = require('node:assert');
const axios = require('axios');
const { planRoute, countTickets, toMs, timeOf, MIN } = require('../planner');
const { findTrip, readTrip } = require('../resrobot');

const start = { id: 0, x: 0, timeSpentMinutes: 0 };
const startTime = toMs('2027-01-04', '12:00');
const place = (id, x, timeSpentMinutes = 5) => ({ id, x, timeSpentMinutes });
const byDistance = (counter) => async (a, b, time) => {
  counter.calls++;
  return { depart: time, arrive: time + Math.abs(a.x - b.x) * MIN, boardings: [time] };
};
const plan = (places, extra = {}) => planRoute({ start, places, startTime, isRoundTrip: false, findTrip: byDistance({ calls: 0 }), ...extra });

test('finds the shortest order', async () => {
  const route = await plan([place(1, 30), place(2, 10), place(3, 20)]);
  assert.deepEqual(route.order.map(p => p.id), [2, 3, 1]);
});

test('few calls, also with 6 places and the trip home', async () => {
  for (const [n, max] of [[3, 24], [4, 35], [5, 48], [6, 63]]) {
    const counter = { calls: 0 };
    const places = Array.from({ length: n }, (_, i) => place(i + 1, (i * 7) % 11 + 1));
    await plan(places, { isRoundTrip: true, findTrip: byDistance(counter) });
    assert.ok(counter.calls <= max, `${n} places: ${counter.calls} calls`);
  }
});

test('counts tickets from the first ride', () => {
  const at = (...mins) => mins.map(m => startTime + m * MIN);
  assert.equal(countTickets(at(10, 84), 75), 1);
  assert.equal(countTickets(at(10, 85), 75), 2);
  assert.equal(countTickets(at(10, 85), 120), 1);
  assert.equal(countTickets([], 75), 0);
  assert.equal(countTickets(at(10), null), null);
});

test('an order that fits one ticket wins over a faster one that does not', async () => {
  const rides = { '0>1': [10, [0]], '1>2': [10, [0]], '0>2': [5, [0]], '2>1': [5, [0]] };
  const places = [place(1, 0, 20), place(2, 0, 90)];
  const findTrip = async (a, b, t) => ({ depart: t, arrive: t + rides[`${a.id}>${b.id}`][0] * MIN, boardings: [t] });
  assert.deepEqual((await plan(places, { findTrip, ticketMinutes: 75 })).order.map(p => p.id), [1, 2]);
  assert.deepEqual((await plan(places, { findTrip })).order.map(p => p.id), [2, 1]);
});

test('an order without a journey is skipped', async () => {
  const findTrip = async (a, b, t) => (a.id === 0 && b.id === 1 ? null : { depart: t, arrive: t + MIN, boardings: [] });
  assert.deepEqual((await plan([place(1, 1), place(2, 2)], { findTrip })).order.map(p => p.id), [2, 1]);
});

const leg = (type, from, to, name = '') => ({ type, name, direction: '', Origin: { name: 'A', date: '2027-01-04', time: from }, Destination: { name: 'B', date: '2027-01-04', time: to } });
const A = { address: 'A', coords: { lat: 59.3, lon: 18 } };
const B = { address: 'B', coords: { lat: 59.4, lon: 18 } };

test('waiting between two rides counts', () => {
  const trip = readTrip({ LegList: { Leg: [leg('JNY', '12:05:00', '12:10:00', 'Buss 4'), leg('JNY', '12:20:00', '12:30:00', 'Tunnelbana 17')] } }, A, B);
  assert.equal((trip.arrive - trip.depart) / MIN, 25);
  assert.equal(trip.steps[1].duration, 10);
  assert.equal(trip.boardings.length, 2);
});

test('a failed call is an error, no result is null, and the earliest arrival wins', async (t) => {
  let answer;
  let asked;
  t.mock.method(axios, 'get', async (url, { params }) => { asked = params; return answer(); });
  answer = () => { throw new Error('down'); };
  await assert.rejects(findTrip(A, B, startTime));
  answer = () => { throw Object.assign(new Error(), { response: { data: { errorCode: 'API_TOO_MANY_REQUESTS' } } }); };
  await assert.rejects(findTrip(A, B, startTime));
  answer = () => ({ data: { errorCode: 'SVC_NO_RESULT' } });
  assert.equal(await findTrip(A, B, startTime), null);
  answer = () => ({ data: { Trip: [{ LegList: { Leg: leg('JNY', '12:01:00', '12:50:00') } }, { LegList: { Leg: leg('JNY', '12:06:00', '12:30:00') } }] } });
  assert.equal(timeOf((await findTrip(A, B, startTime)).arrive), '12:30');
  await findTrip(A, B, toMs('2027-01-05', '00:30'));
  assert.equal(`${asked.date} ${asked.time}`, '2027-01-05 00:30');
});
