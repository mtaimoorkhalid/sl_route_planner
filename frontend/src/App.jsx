import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';

// --- CUSTOM AUTOCOMPLETE COMPONENT ---
function AddressAutocomplete({ value, onChange, placeholder, style }) {
  const [suggestions, setSuggestions] = useState([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const debounceTimer = useRef(null);

  const handleInputChange = (e) => {
    const text = e.target.value;
    onChange(text);

    if (debounceTimer.current) clearTimeout(debounceTimer.current);

    if (text.length >= 3) {
      debounceTimer.current = setTimeout(async () => {
        try {
          const res = await axios.get(`http://localhost:5000/api/autocomplete?q=${text}`);
          setSuggestions(res.data.suggestions);
          setShowDropdown(true);
        } catch (error) {
          console.error("Autocomplete failed:", error);
        }
      }, 400); 
    } else {
      setShowDropdown(false);
      setSuggestions([]);
    }
  };

  const handleSelect = (suggestion) => {
    onChange(suggestion);
    setShowDropdown(false);
  };

  return (
    <div style={{ position: 'relative', flex: style?.flex, width: style?.width }}>
      <input
        type="text"
        value={value}
        onChange={handleInputChange}
        placeholder={placeholder}
        style={{ ...style, width: '100%' }}
        required
      />
      
      {showDropdown && suggestions.length > 0 && (
        <ul style={{
          position: 'absolute', top: 'calc(100% + 4px)', left: 0, right: 0, 
          background: 'white', border: '1px solid #e0e0e0', borderRadius: '8px',
          listStyle: 'none', padding: '8px 0', margin: 0, zIndex: 1000,
          boxShadow: '0 10px 25px rgba(0,0,0,0.1)',
          maxHeight: '220px', overflowY: 'auto',
          fontSize: '14px' 
        }}>
          {suggestions.map((sug, i) => (
            <li 
              key={i} 
              onClick={() => handleSelect(sug)}
              style={{ 
                  padding: '10px 16px', cursor: 'pointer', 
                  display: 'flex', alignItems: 'center', gap: '10px',
                  color: '#444', transition: 'background 0.2s'
              }}
              onMouseEnter={(e) => { e.target.style.background = '#f0f5ff'; e.target.style.color = '#0055ff'; }}
              onMouseLeave={(e) => { e.target.style.background = 'white'; e.target.style.color = '#444'; }}
            >
              <span style={{ fontSize: '16px', pointerEvents: 'none' }}>📍</span> 
              <span style={{ pointerEvents: 'none' }}>{sug}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// --- MAIN APP ---
function App() {
  const [homeAddress, setHomeAddress] = useState("");
  
  const [departureTime, setDepartureTime] = useState(() => {
    const now = new Date();
    const tzOffset = now.getTimezoneOffset() * 60000;
    return new Date(Date.now() - tzOffset).toISOString().slice(0, 16);
  });
  
  const [isRoundTrip, setIsRoundTrip] = useState(true);
  const [destinations, setDestinations] = useState([
    { address: "", timeSpentMinutes: 10 }
  ]);
  const [result, setResult] = useState(null);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if ("geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition(async (position) => {
        const { latitude, longitude } = position.coords;
        try {
          const res = await axios.get(`http://localhost:5000/api/reverse-geocode?lat=${latitude}&lon=${longitude}`);
          if (res.data.address) {
            setHomeAddress(res.data.address);
          }
        } catch (error) {
          console.error("Failed to reverse geocode location:", error);
        }
      });
    }
  }, []);

  const addDestination = () => {
    setDestinations([...destinations, { address: "", timeSpentMinutes: 0 }]);
  };

  const handleDestinationChange = (index, field, value) => {
    const updatedDestinations = [...destinations];
    updatedDestinations[index][field] = value;
    setDestinations(updatedDestinations);
  };

  const calculateRoute = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    setResult(null);

    const payload = { homeAddress, departureTime, isRoundTrip, destinations };
    
    try {
      const response = await axios.post('http://localhost:5000/api/calculate-route', payload);
      setResult(response.data.bestRoute);
    } catch (error) {
      console.error("Failed to calculate route:", error);
      alert("Error calculating route. Check your Express server console for details.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div style={{ maxWidth: '650px', margin: '40px auto', fontFamily: 'sans-serif', color: '#333' }}>
      <h1 style={{ textAlign: 'center' }}>SL Route Optimizer</h1>
      
      <form onSubmit={calculateRoute} style={{ background: '#f5f5f5', padding: '20px', borderRadius: '8px', boxShadow: '0 4px 6px rgba(0,0,0,0.1)' }}>
        
        <div style={{ marginBottom: '15px' }}>
          <label style={{ display: 'block', fontWeight: 'bold', marginBottom: '5px' }}>Current Location (Home):</label>
          <AddressAutocomplete 
            value={homeAddress} 
            onChange={(val) => setHomeAddress(val)} 
            placeholder="Locating you..."
            style={{ padding: '10px', boxSizing: 'border-box', border: '1px solid #ccc', borderRadius: '4px' }}
          />
        </div>

        <div style={{ marginBottom: '15px' }}>
          <label style={{ display: 'block', fontWeight: 'bold', marginBottom: '5px' }}>Departure Time:</label>
          <input 
            type="datetime-local" 
            value={departureTime} 
            onChange={(e) => setDepartureTime(e.target.value)}
            style={{ width: '100%', padding: '10px', boxSizing: 'border-box', border: '1px solid #ccc', borderRadius: '4px' }}
            required
          />
        </div>

        <div style={{ marginBottom: '20px', padding: '10px', background: '#e3f2fd', borderRadius: '4px' }}>
          <label style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <input 
              type="checkbox" 
              checked={isRoundTrip} 
              onChange={(e) => setIsRoundTrip(e.target.checked)} 
              style={{ width: '18px', height: '18px' }}
            />
            <b>Return to Home (Round Trip)</b>
          </label>
        </div>

        <h3 style={{ borderBottom: '2px solid #ddd', paddingBottom: '5px' }}>Destinations</h3>
        {destinations.map((dest, index) => (
          <div key={index} style={{ display: 'flex', gap: '10px', marginBottom: '12px' }}>
            
            <AddressAutocomplete 
              value={dest.address} 
              onChange={(val) => handleDestinationChange(index, 'address', val)} 
              placeholder={`Destination ${index + 1} Address`}
              style={{ flex: 2, padding: '10px', border: '1px solid #ccc', borderRadius: '4px' }}
            />

            <input 
              type="number" 
              placeholder="Mins spent"
              value={dest.timeSpentMinutes}
              onChange={(e) => handleDestinationChange(index, 'timeSpentMinutes', parseInt(e.target.value) || 0)}
              style={{ flex: 1, padding: '10px', border: '1px solid #ccc', borderRadius: '4px' }}
              required
            />
          </div>
        ))}

        <button type="button" onClick={addDestination} style={{ marginBottom: '20px', cursor: 'pointer', background: 'transparent', border: '2px dashed #0055ff', color: '#0055ff', padding: '10px', width: '100%', borderRadius: '4px', fontWeight: 'bold' }}>
          + Add Another Destination
        </button>

        <button type="submit" disabled={isLoading} style={{ padding: '15px', background: isLoading ? '#9e9e9e' : '#0055ff', color: 'white', border: 'none', borderRadius: '4px', cursor: isLoading ? 'not-allowed' : 'pointer', width: '100%', fontSize: '18px', fontWeight: 'bold', transition: 'background 0.3s' }}>
          {isLoading ? 'Calculating Best Route...' : 'Calculate Best Route'}
        </button>
      </form>

      {/* RESULT DISPLAY AREA */}
      {result && (
        <div style={{ marginTop: '30px', padding: '25px', border: '2px solid #0055ff', borderRadius: '8px', backgroundColor: '#fff', boxShadow: '0 4px 12px rgba(0,85,255,0.15)' }}>
          <h2 style={{ marginTop: 0, color: '#0055ff' }}>Optimal Itinerary Found!</h2>
          <div style={{ display: 'flex', gap: '20px', marginBottom: '20px', background: '#f5f5f5', padding: '15px', borderRadius: '6px' }}>
            <p style={{ margin: 0 }}><b>Total Journey:</b> {result.totalTripDuration} mins</p>
            <p style={{ margin: 0 }}><b>Total Transit:</b> {result.totalTransitMinutes} mins</p>
          </div>
          
          <div>
            {result.itinerary.map((leg, i) => (
              <div key={i} style={{ marginBottom: '30px', padding: '20px', background: '#fff', borderRadius: '8px', border: '1px solid #e0e0e0', boxShadow: '0 2px 8px rgba(0,0,0,0.04)' }}>
                
                <div style={{ fontWeight: 'bold', fontSize: '18px', marginBottom: '15px', color: '#111', borderBottom: '2px solid #f0f0f0', paddingBottom: '10px' }}>
                  Leg {i + 1}: <span style={{ color: '#0055ff' }}>{leg.from.split(',')[0]}</span> ➔ <span style={{ color: '#0055ff' }}>{leg.to.split(',')[0]}</span>
                </div>
                
                <div style={{ color: '#555', marginBottom: '20px', display: 'flex', justifyContent: 'space-between', background: '#f8f9fa', padding: '10px 15px', borderRadius: '6px' }}>
                  <span>Depart: <b style={{ color: '#d32f2f' }}>{leg.departTime}</b></span>
                  <span>Arrive: <b style={{ color: '#388e3c' }}>{leg.arriveTime}</b></span>
                  <span style={{ fontWeight: 'bold' }}>{leg.transitDuration} mins</span>
                </div>

                {/* VISUAL TIMELINE - RESTORED TO THE VERSION YOU LOVED */}
                <div style={{ paddingLeft: '24px', borderLeft: '3px solid #0055ff', marginLeft: '16px', position: 'relative' }}>
                  {leg.steps && leg.steps.map((step, stepIdx) => (
                    <div key={stepIdx} style={{ position: 'relative', padding: '15px 0', display: 'flex', alignItems: 'center', gap: '15px' }}>
                      
                      <div style={{ position: 'absolute', left: '-31px', top: '50%', transform: 'translateY(-50%)', background: 'white', border: '3px solid #0055ff', width: '12px', height: '12px', borderRadius: '50%' }}></div>

                      <span style={{ fontSize: '22px', background: '#f0f4f8', padding: '8px', borderRadius: '50%', minWidth: '40px', textAlign: 'center', boxShadow: '0 1px 3px rgba(0,0,0,0.1)' }}>
                        {step.icon}
                      </span>
                      
                      <span style={{ 
                          fontSize: '15px', 
                          color: step.type === 'WALK' ? '#777' : '#111',
                          fontWeight: step.type === 'WALK' ? 'normal' : '600',
                          lineHeight: '1.4',
                          flex: 1
                      }}>
                          {step.instruction}
                      </span>
                      
                      <span style={{ color: '#0055ff', fontSize: '14px', fontWeight: 'bold', marginLeft: 'auto', minWidth: '50px', textAlign: 'right' }}>
                          {step.duration} min
                      </span>
                    </div>
                  ))}
                </div>

                {/* DESTINATION APPOINTMENT TIME */}
                {leg.stayDuration > 0 && (
                  <div style={{ marginTop: '20px', padding: '12px 15px', background: '#fff3e0', color: '#e65100', borderLeft: '4px solid #ffb74d', borderRadius: '0 6px 6px 0', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <span style={{ fontSize: '20px' }}>⏱️</span> 
                    <span>Appointment: Stay at destination for {leg.stayDuration} minutes</span>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default App;