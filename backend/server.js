require('dotenv').config();
const express = require('express');
const cors = require('cors');
const axios = require('axios');
const app = express();

app.use(express.json());
app.use(cors());

// --- UTILITY FUNCTIONS ---
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

const geocodeAddress = async (address) => {
  try {
    const response = await axios.get('https://nominatim.openstreetmap.org/search', {
      params: { q: address, format: 'json', limit: 1 },
      headers: { 'User-Agent': 'SL-Route-Planner-App/1.0' }
    });
    if (response.data && response.data.length > 0) {
      return { lat: parseFloat(response.data[0].lat), lon: parseFloat(response.data[0].lon) };
    }
    return null;
  } catch (error) {
    console.error(`Geocoding error for ${address}:`, error.message);
    return null;
  }
};

const getPermutations = (arr) => {
  if (arr.length === 0) return [[]];
  const firstElem = arr[0];
  const rest = arr.slice(1);
  const permsWithoutFirst = getPermutations(rest);
  const allPermutations = [];
  permsWithoutFirst.forEach(perm => {
    for (let i = 0; i <= perm.length; i++) {
      allPermutations.push([...perm.slice(0, i), firstElem, ...perm.slice(i)]);
    }
  });
  return allPermutations;
};

// --- DATA CLEANERS ---
// Removes "(Stockholm kn)", "(Solna kn)", etc.
const cleanStr = (str) => (str ? str.replace(/\s*\([^)]*\)/g, '').trim() : '');
// Removes "Länstrafik -"
const cleanVehicle = (str) => (str ? str.replace(/Länstrafik\s*-?\s*/gi, '').trim() : 'Transit');


const getRealTransitDetails = async (originLoc, destLoc, departureTimeDate) => {
  try {
    const latDiff = Math.abs(originLoc.coords.lat - destLoc.coords.lat);
    const lonDiff = Math.abs(originLoc.coords.lon - destLoc.coords.lon);
    
    if (latDiff < 0.001 && lonDiff < 0.001) {
      return { 
        totalMins: 0, 
        steps: [{ type: 'WALK', icon: '🚶', instruction: `Walk to ${destLoc.address.split(',')[0]} (You are already there!)`, duration: 0 }] 
      };
    }

    const timeStr = departureTimeDate.toTimeString().slice(0, 5);
    const dateStr = departureTimeDate.toISOString().slice(0, 10);

    const response = await axios.get('https://api.resrobot.se/v2.1/trip', {
      params: {
        format: 'json',
        accessId: process.env.RESROBOT_API_KEY,
        originCoordLat: originLoc.coords.lat,
        originCoordLong: originLoc.coords.lon,
        destCoordLat: destLoc.coords.lat,
        destCoordLong: destLoc.coords.lon,
        time: timeStr,
        date: dateStr
      }
    });

    if (response.data && response.data.Trip && response.data.Trip.length > 0) {
      const bestTrip = response.data.Trip[0];
      const legs = Array.isArray(bestTrip.LegList.Leg) ? bestTrip.LegList.Leg : [bestTrip.LegList.Leg];
      
      let totalMins = 0;
      const steps = legs.map((leg, index) => {
        const departStr = `${leg.Origin.date}T${leg.Origin.time}`;
        const arriveStr = `${leg.Destination.date}T${leg.Destination.time}`;
        const durationMins = Math.round((new Date(arriveStr) - new Date(departStr)) / 60000);
        totalMins += durationMins;

        // Apply clean strings to remove the bloated municipality text
        let originName = cleanStr(leg.Origin.name);
        let destName = cleanStr(leg.Destination.name);

        if (index === 0 && originName.includes(',')) originName = cleanStr(originLoc.address.split(',')[0]);
        if (index === legs.length - 1 && destName.includes(',')) destName = cleanStr(destLoc.address.split(',')[0]);

        let icon = '🚶';
        let instruction = 'Walk';

        if (leg.type === 'WALK') {
          instruction = `Walk from ${originName} to ${destName}`;
        } else {
          const name = cleanVehicle(leg.name);
          const direction = cleanStr(leg.direction);
          
          // WE RESTORED THE DROP OFF TEXT HERE!
          instruction = `Take ${name}${direction ? ' towards ' + direction : ''}. Get off at ${destName}.`;

          const lowerName = name.toLowerCase();
          if (lowerName.includes('buss')) icon = '🚌';
          else if (lowerName.includes('tunnelbana')) icon = '🚇';
          else if (lowerName.includes('pendeltåg') || lowerName.includes('train')) icon = '🚆';
          else if (lowerName.includes('spårvagn') || lowerName.includes('tram')) icon = '🚋';
          else icon = '🚍'; 
        }
        return { type: leg.type, icon, instruction, duration: durationMins };
      });
      return { totalMins, steps };
    }
    return { totalMins: 0, steps: [{ icon: '❌', instruction: 'No route found by Trafiklab', duration: 0 }] };
  } catch (error) {
    console.error("ResRobot API Error:", error.response ? error.response.data : error.message);
    return { totalMins: 0, steps: [{ icon: '⚠️', instruction: 'API Error', duration: 0 }] };
  }
};

app.get('/api/reverse-geocode', async (req, res) => {
  try {
    const { lat, lon } = req.query;
    const response = await axios.get('https://nominatim.openstreetmap.org/reverse', {
      params: { lat, lon, format: 'json' },
      headers: { 'User-Agent': 'SL-Route-Planner-App/1.0' }
    });
    const addressInfo = response.data.address;
    const cleanAddress = `${addressInfo.road || ''} ${addressInfo.house_number || ''}, ${addressInfo.city || addressInfo.town || ''}`.trim();
    res.json({ address: cleanAddress.replace(/^, | ,/g, '') });
  } catch (error) {
    res.status(500).json({ error: "Failed to reverse geocode" });
  }
});

app.get('/api/autocomplete', async (req, res) => {
  try {
    const { q } = req.query;
    if (!q || q.length < 3) return res.json({ suggestions: [] });

    const response = await axios.get('https://api.resrobot.se/v2.1/location.name', {
      params: { input: q, format: 'json', accessId: process.env.RESROBOT_API_KEY, maxNo: 5 }
    });

    const locations = response.data.stopLocationOrCoordLocation || [];
    const suggestions = locations.map(loc => {
      if (loc.StopLocation) return loc.StopLocation.name;
      if (loc.CoordLocation) return loc.CoordLocation.name;
      return null;
    }).filter(Boolean);

    res.json({ suggestions });
  } catch (error) {
    console.error("Autocomplete Error:", error.message);
    res.status(500).json({ error: "Failed to fetch suggestions" });
  }
});

app.post('/api/calculate-route', async (req, res) => {
  try {
    const { homeAddress, departureTime, isRoundTrip, destinations } = req.body;
    
    const homeCoords = await geocodeAddress(homeAddress);
    if (!homeCoords) return res.status(400).json({ error: "Could not geocode Home Address." });

    const geocodedDestinations = [];
    for (const dest of destinations) {
      await sleep(1000); 
      const coords = await geocodeAddress(dest.address);
      if (coords) geocodedDestinations.push({ ...dest, coords });
    }

    const permutations = getPermutations(geocodedDestinations);
    let bestRoute = null;
    let minTotalTime = Infinity;

    for (const sequence of permutations) {
      let currentSequence = [...sequence];
      if (isRoundTrip) {
        currentSequence.push({ address: homeAddress, coords: homeCoords, timeSpentMinutes: 0 });
      }

      let currentTime = new Date(departureTime);
      let currentLoc = { address: homeAddress, coords: homeCoords };
      let timeline = [];
      let totalTransitMinutes = 0;

      for (const nextStop of currentSequence) {
        await sleep(500); 
        const transitDetails = await getRealTransitDetails(currentLoc, nextStop, currentTime);
        const transitTimeMins = transitDetails.totalMins;
        
        let arrivalTime = new Date(currentTime.getTime() + transitTimeMins * 60000);
        
        timeline.push({
          from: currentLoc.address,
          to: nextStop.address,
          departTime: currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          arriveTime: arrivalTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          transitDuration: transitTimeMins,
          stayDuration: nextStop.timeSpentMinutes,
          steps: transitDetails.steps 
        });

        currentTime = new Date(arrivalTime.getTime() + (nextStop.timeSpentMinutes * 60000));
        currentLoc = nextStop;
        totalTransitMinutes += transitTimeMins;
      }

      const totalTripDuration = (currentTime - new Date(departureTime)) / 60000;
      if (totalTripDuration < minTotalTime) {
        minTotalTime = totalTripDuration;
        bestRoute = { itinerary: timeline, totalTripDuration, totalTransitMinutes };
      }
    }

    res.json({ status: "success", bestRoute });
  } catch (error) {
    console.error("Server Error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));