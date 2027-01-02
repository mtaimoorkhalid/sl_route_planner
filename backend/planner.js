// Finds the best order to visit the places. No network here, so it can be tested.
// Times are Swedish clock times kept as if they were UTC, so the server's time zone doesn't matter.

const MIN = 60000;
const MAX_PLACES = 6;
const CHECKED_ORDERS = 3;

const toMs = (date, time) => Date.parse(`${date}T${time.slice(0, 5)}:00Z`);
const dateOf = (ms) => new Date(ms).toISOString().slice(0, 10);
const timeOf = (ms) => new Date(ms).toISOString().slice(11, 16);

const getPermutations = (arr) => {
  if (arr.length === 0) return [[]];
  return arr.flatMap((item, i) =>
    getPermutations([...arr.slice(0, i), ...arr.slice(i + 1)]).map(rest => [item, ...rest]));
};

// How many tickets the rides need, when a new one starts at the first ride after the old one ran out
const countTickets = (boardings, ticketMinutes) => {
  if (!ticketMinutes) return null;
  let tickets = 0;
  let validUntil = -Infinity;
  for (const time of boardings) {
    if (time >= validUntil) {
      tickets++;
      validUntil = time + ticketMinutes * MIN;
    }
  }
  return tickets;
};

// Follows one order from start to end. Returns null when a part has no journey.
const followOrder = async (start, order, startTime, findTrip) => {
  let now = startTime;
  let from = start;
  const legs = [];
  const boardings = [];
  for (const to of order) {
    const trip = await findTrip(from, to, now);
    if (!trip) return null;
    legs.push({ from, to, leave: now, trip });
    boardings.push(...trip.boardings);
    now = trip.arrive + to.timeSpentMinutes * MIN;
    from = to;
  }
  return { legs, boardings, end: now };
};

const planRoute = async ({ start, places, startTime, isRoundTrip, ticketMinutes, findTrip }) => {
  const cache = new Map();
  const cachedTrip = async (from, to, time) => {
    const key = `${from.id}>${to.id}@${time}`;
    if (!cache.has(key)) cache.set(key, await findTrip(from, to, time));
    return cache.get(key);
  };

  const rate = (route) => ({ ...route, tickets: countTickets(route.boardings, ticketMinutes) });
  const better = (a, b) => (b.tickets <= 1) - (a.tickets <= 1) || a.end - b.end;
  const tryOrders = async (orders, lookup) => {
    const routes = [];
    for (const order of orders) {
      const route = await followOrder(start, order, startTime, lookup);
      if (route) routes.push({ ...rate(route), order });
    }
    return routes.sort(better);
  };

  let orders = getPermutations(places);
  if (isRoundTrip) orders = orders.map(o => [...o, { ...start, timeSpentMinutes: 0 }]);

  // With 4 places or more, look up each pair once and compare the orders with those times.
  // Only the best few are then checked with the real departures.
  if (places.length > 3) {
    const estimate = async (from, to, time) => {
      const trip = await cachedTrip(from, to, startTime);
      if (!trip) return null;
      const shift = time - trip.depart;
      return { depart: time, arrive: trip.arrive + shift, boardings: trip.boardings.map(b => b + shift) };
    };
    orders = (await tryOrders(orders, estimate)).slice(0, CHECKED_ORDERS).map(r => r.order);
  }
  return (await tryOrders(orders, cachedTrip))[0] || null;
};

module.exports = { planRoute, countTickets, getPermutations, toMs, dateOf, timeOf, MIN, MAX_PLACES };
