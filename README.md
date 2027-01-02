# SL Route Planner

A single SL ticket in Stockholm works for 75 minutes, and you can change as many times as you want in that time. So when I had a few places to go to, I tried to plan them so that one ticket covers all of it. But it is hard to know which place to go to first. I could not find an app that tells me this. The apps I know take you from one place to another, but they don't plan the whole trip.

So I made this one. I write where I start, what time I leave, which places I want to go to, and how long I will stay at each place. Then it checks the bus, metro and train times and gives me the complete route: go to this place first, take this bus, get off at this station, then go to the next one. This way I am done in less time and with less effort. It can also plan the way back home, and it tells me if one ticket is enough. If your ticket is longer than 75 minutes you can change the time, or leave it empty if you don't care about it.

## How it works

It compares every possible order of the places and picks the one that finishes first. An order that fits in one ticket always wins over one that needs two.

The first version looked up every journey in every order. With 6 places and the way home that is 5,040 requests, and the free key allows 45 in a minute. Now, with 4 places or more, it looks up each pair of places once, compares all the orders with those times, and only checks the best 3 with the real departures. That is at most 63 requests for 6 places.

The journeys come from the ResRobot API from Trafiklab, which has the times for SL. OpenStreetMap is used to find the addresses on the map. The backend is Node.js with Express, and the frontend is React with Vite.

## How to run it

You need Node.js and a free ResRobot key from [trafiklab.se](https://www.trafiklab.se).

Start the backend:

```bash
cd backend
npm install
cp .env.example .env   # add your key
npm run dev            # http://localhost:5000
```

Then the frontend:

```bash
cd frontend
npm install
npm run dev            # http://localhost:5173
```

## What is not good yet

- You can add up to 6 places. With 5 or 6 it can take a minute or more, because it stays under the limit of the free key.
- With 4 places or more the first comparison uses the travel times from when you leave. They change during the day, so sometimes it can miss an order that is a few minutes faster.
- The ticket is counted from the first ride, and every ride must start before it runs out.

To run the tests: `cd backend && npm test`. They don't need a key.

## License

You're welcome to read the code and learn from it. If you'd like to use it in your own project, please send me a message first. I'm happy to hear from you. The details are in the [LICENSE](LICENSE) file.
