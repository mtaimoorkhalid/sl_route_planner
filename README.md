# SL Route Planner

Finds the fastest order to visit several places in Stockholm by public transport.

I often have several places to visit in one day, and no app would tell me which one to go to first. They all plan one trip from A to B. So I made this one.

You enter your home address, when you want to leave, and the places you want to go with the minutes you will stay at each. It tries every order with real bus, metro and train journeys, and gives you the one that gets you through the day fastest: which place comes first, which line to take, where to get off, and when you leave and arrive. It can include the trip back home.

## Stack

- **Backend:** Node.js, Express, axios
- **Frontend:** React, Vite
- **Data:** ResRobot v2.1 API (Trafiklab) for journeys and stop names, OpenStreetMap Nominatim for geocoding

## Run it

You need Node.js and a free ResRobot API key from [trafiklab.se](https://www.trafiklab.se).

```bash
cd backend
npm install
cp .env.example .env   # add your key
npm run dev            # http://localhost:5000
```

```bash
cd frontend
npm install
npm run dev            # http://localhost:5173
```

## Limits

- It checks every possible order, so the number of lookups grows fast with each extra destination.
- The backend pauses between API calls, so a search with several places takes a while.

## License

All rights reserved. You are welcome to read the code. To use any of it, ask me first, and credit me if I say yes. See [LICENSE](LICENSE).
