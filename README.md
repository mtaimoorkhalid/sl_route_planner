# SL Route Planner

Finds the fastest order to visit several places in Stockholm by public transport.

You enter a home address, a departure time and a list of destinations with the minutes you will spend at each. The backend tries every visiting order, looks up real journeys for each one and returns the quickest itinerary with step-by-step directions. It can include the trip back home.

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
