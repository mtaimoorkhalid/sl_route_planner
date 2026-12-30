# SL Route Planner

Many times I have multiple places to go to in one day, and I don't know which one I should go to first. I could not find an app that tells me this. The apps I know take you from one place to another, but they don't plan the whole day.

So I made this one. I write where I start, what time I leave, which places I want to go to, and how long I will stay at each place. Then it checks the bus, metro and train times and gives me the complete route: go to this place first, take this bus, get off at this station, then go to the next one. This way I am done in less time and with less effort. It can also plan the way back home.

## How it works

It tries every possible order of the places and looks up the real journeys for each one. Then it picks the order that takes the least time.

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

Because it tries every order, it gets slow when you add many places. It also waits a little between the requests to the APIs. Three places are fine, four take about a minute, and with five you wait more than six minutes.

## License

You're welcome to read the code and learn from it. If you'd like to use it in your own project, please send me a message first. I'm happy to hear from you. The details are in the [LICENSE](LICENSE) file.
