import { useState, useEffect, useRef } from "react";
import { Save, ArrowRight, X, GripVertical, MapPin, Layers } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useNavigate } from "react-router-dom";
import { PageHeader } from "@/components/navigation/PageHeader";
import { useToast } from "@/hooks/use-toast";
import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";
import { PortSearch } from "@/components/route-planner/PortSearch";
import { WaypointList } from "@/components/route-planner/WaypointList";
import { RouteSummary } from "@/components/route-planner/RouteSummary";
import { LayerTogglePanel } from "@/components/route-planner/LayerTogglePanel";
import { generateMaritimeRoute } from "@/utils/maritimeRouting";
import { cn } from "@/lib/utils";

export interface Waypoint {
  id: string;
  name: string;
  country: string;
  coordinates: [number, number];
  unlocode?: string;
  portType?: string;
}

// Demo voyage waypoints
const demoWaypoints: Waypoint[] = [
  {
    id: "demo-1",
    name: "Le Havre",
    country: "France",
    coordinates: [0.10770356922373026, 49.491166512940964],
    unlocode: "FRLEH",
    portType: "commercial",
  },
  {
    id: "demo-2",
    name: "Covenas",
    country: "Colombia",
    coordinates: [-75.67971528736547, 9.401854301621412],
    unlocode: "COCVE",
    portType: "commercial",
  },
  {
    id: "demo-3",
    name: "Port Neches",
    country: "United States",
    coordinates: [-93.95855918629691, 29.992127822360914],
    unlocode: "USPNC",
    portType: "terminal",
  },
];

export default function RoutePlanner() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const mapContainer = useRef<HTMLDivElement>(null);
  const map = useRef<mapboxgl.Map | null>(null);
  const [waypoints, setWaypoints] = useState<Waypoint[]>(demoWaypoints);
  const [mapLoaded, setMapLoaded] = useState(false);
  const [layersVisible, setLayersVisible] = useState({
    weather: false,
    piracy: false,
    hazards: false,
    traffic: false,
    charts: false,
  });

  // Initialize map
  useEffect(() => {
    if (!mapContainer.current) return;

    const mapboxToken = import.meta.env.VITE_MAPBOX_TOKEN || 'pk.eyJ1IjoibXNoYW1pIiwiYSI6ImNtMGljY28zMzBqZGsycXF4MGppdmE0bWUifQ.nWArfpCw78mToZi2cN-e8w';
    mapboxgl.accessToken = mapboxToken;

    map.current = new mapboxgl.Map({
      container: mapContainer.current,
      style: "mapbox://styles/mapbox/navigation-night-v1",
      center: [-30, 25], // Center between waypoints
      zoom: 3,
      pitch: 0,
    });

    map.current.on("load", () => {
      setMapLoaded(true);
      // Fit bounds to show all demo waypoints
      if (demoWaypoints.length > 0) {
        const bounds = new mapboxgl.LngLatBounds();
        demoWaypoints.forEach((wp) => bounds.extend(wp.coordinates));
        map.current?.fitBounds(bounds, { padding: 100, duration: 0 });
      }
    });

    return () => {
      map.current?.remove();
    };
  }, []);

  // Update route visualization when waypoints change
  useEffect(() => {
    if (!map.current || !mapLoaded || waypoints.length < 2) {
      // Remove existing route if less than 2 waypoints
      if (map.current?.getSource("route")) {
        map.current.removeLayer("route-line");
        map.current.removeSource("route");
      }
      return;
    }

    // Generate maritime route with great circle sailing and land avoidance
    const waypointCoords = waypoints.map((wp) => wp.coordinates);
    const maritimeRoute = generateMaritimeRoute(waypointCoords);

    // Remove existing route
    if (map.current.getSource("route")) {
      map.current.removeLayer("route-line");
      map.current.removeSource("route");
    }

    // Add route line with great circle path
    map.current.addSource("route", {
      type: "geojson",
      data: {
        type: "Feature",
        properties: {},
        geometry: {
          type: "LineString",
          coordinates: maritimeRoute,
        },
      },
    });

    map.current.addLayer({
      id: "route-line",
      type: "line",
      source: "route",
      layout: {
        "line-join": "round",
        "line-cap": "round",
      },
      paint: {
        "line-color": "#22d3ee",
        "line-width": 4,
        "line-opacity": 0.9,
      },
    });

    // Fit bounds to show all waypoints
    if (waypointCoords.length > 0) {
      const bounds = new mapboxgl.LngLatBounds();
      waypointCoords.forEach((coord) => bounds.extend(coord));
      map.current.fitBounds(bounds, { padding: 100 });
    }
  }, [waypoints, mapLoaded]);

  // Update waypoint markers on map
  useEffect(() => {
    if (!map.current || !mapLoaded) return;

    // Remove existing markers
    const existingMarkers = document.querySelectorAll(".waypoint-marker");
    existingMarkers.forEach((marker) => marker.remove());

    // Add new markers
    waypoints.forEach((waypoint, index) => {
      const el = document.createElement("div");
      el.className = "waypoint-marker";
      el.innerHTML = `
        <div style="
          width: 32px;
          height: 32px;
          background: #22d3ee;
          border: 3px solid white;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          font-weight: bold;
          color: white;
          font-size: 12px;
          box-shadow: 0 2px 8px rgba(0,0,0,0.3);
        ">${index + 1}</div>
      `;

      new mapboxgl.Marker(el)
        .setLngLat(waypoint.coordinates)
        .setPopup(
          new mapboxgl.Popup({ offset: 25 }).setHTML(`
            <div style="color: #0f172a; padding: 8px;">
              <strong>${waypoint.name}</strong><br/>
              <span style="font-size: 12px; color: #64748b;">${waypoint.country}</span>
            </div>
          `)
        )
        .addTo(map.current!);
    });
  }, [waypoints, mapLoaded]);

  const handleAddWaypoint = (waypoint: Waypoint) => {
    setWaypoints([...waypoints, waypoint]);
    // Zoom to new waypoint
    if (map.current) {
      map.current.flyTo({
        center: waypoint.coordinates,
        zoom: 8,
        duration: 1500,
      });
    }
  };

  const handleRemoveWaypoint = (id: string) => {
    setWaypoints(waypoints.filter((wp) => wp.id !== id));
  };

  const handleReorderWaypoints = (newOrder: Waypoint[]) => {
    setWaypoints(newOrder);
  };

  const handleFocusWaypoint = (waypoint: Waypoint) => {
    if (map.current) {
      map.current.flyTo({
        center: waypoint.coordinates,
        zoom: 8,
        duration: 1500,
      });
    }
  };

  const handleClearAll = () => {
    if (confirm("Are you sure you want to clear all waypoints?")) {
      setWaypoints([]);
    }
  };

  // Calculate distance between two coordinates (Haversine formula)
  const calculateDistance = (coord1: [number, number], coord2: [number, number]): number => {
    const R = 3440; // Earth radius in nautical miles
    const [lon1, lat1] = coord1;
    const [lon2, lat2] = coord2;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  };

  const handleSaveDraft = () => {
    if (waypoints.length < 2) {
      toast({
        title: "Cannot Save Route",
        description: "Please add at least 2 waypoints to create a route.",
        variant: "destructive",
      });
      return;
    }

    try {
      // Calculate total distance
      let totalDistance = 0;
      for (let i = 0; i < waypoints.length - 1; i++) {
        totalDistance += calculateDistance(waypoints[i].coordinates, waypoints[i + 1].coordinates);
      }

      // Estimate voyage time (assuming average speed of 15 knots)
      const averageSpeed = 15; // knots
      const estimatedHours = totalDistance / averageSpeed;
      const estimatedDays = Math.ceil(estimatedHours / 24);

      // Generate route name from first and last waypoint
      const routeName = waypoints.length > 0
        ? `${waypoints[0].name} → ${waypoints[waypoints.length - 1].name}`
        : "Unnamed Route";

      // Create voyage object matching Dashboard format
      const voyage = {
        id: `draft-${Date.now()}`,
        routeName,
        vesselName: "MV Pacific Star", // Default vessel name, could be from user settings
        lastUpdated: new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }),
        status: "draft" as const,
        distance: Math.round(totalDistance),
        duration: `${estimatedDays} days`,
        charts: ["UKHO 1234", "UKHO 5678"], // Default charts, could be calculated based on route
        regulationSummary: "Pending compliance review",
        route: {
          start: waypoints[0].coordinates,
          end: waypoints[waypoints.length - 1].coordinates,
          waypoints: waypoints.map((wp) => wp.coordinates),
        },
        waypoints: waypoints, // Store full waypoint data for editing
      };

      // Get existing saved routes from localStorage
      const savedRoutes = JSON.parse(localStorage.getItem("savedRoutes") || "[]");
      
      // Add new route
      savedRoutes.push(voyage);
      
      // Save to localStorage
      localStorage.setItem("savedRoutes", JSON.stringify(savedRoutes));

      toast({
        title: "Route Saved",
        description: `Draft route "${routeName}" has been saved successfully.`,
      });

      // Navigate to dashboard after a short delay to show the saved route
      setTimeout(() => {
        navigate("/dashboard");
      }, 1500);
    } catch (error) {
      toast({
        title: "Error Saving Route",
        description: "Failed to save the route. Please try again.",
        variant: "destructive",
      });
      console.error("Error saving route:", error);
    }
  };

  const handleNext = () => {
    if (waypoints.length < 2) {
      alert("Please add at least 2 waypoints to create a route.");
      return;
    }
    
    // Store current route waypoints for route comparison
    const currentRoute = {
      waypoints: waypoints,
      coordinates: waypoints.map((wp) => wp.coordinates),
      routeName: waypoints.length > 0
        ? `${waypoints[0].name} → ${waypoints[waypoints.length - 1].name}`
        : "Unnamed Route",
    };
    
    localStorage.setItem("currentRoute", JSON.stringify(currentRoute));
    
    // Navigate to loading page
    navigate("/loading");
  };

  return (
    <div className="h-screen flex flex-col bg-background overflow-hidden">
      {/* Top Bar */}
      <PageHeader
        title="Plan New Voyage"
        description="Search ports, add stops, and build your route."
        backTo="/dashboard"
      />

      {/* Main Content */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Sidebar */}
        <div className="w-[28%] min-w-[320px] bg-card border-r border-border/50 flex flex-col overflow-hidden">
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {/* Port Search */}
            <PortSearch onSelectPort={handleAddWaypoint} map={map.current} />

            {/* Waypoints List */}
            <WaypointList
              waypoints={waypoints}
              onRemove={handleRemoveWaypoint}
              onReorder={handleReorderWaypoints}
              onFocus={handleFocusWaypoint}
              onClearAll={handleClearAll}
            />

            {/* Route Summary */}
            {waypoints.length >= 2 && (
              <RouteSummary waypoints={waypoints} />
            )}
          </div>

          {/* Action Buttons Footer */}
          <div className="p-4 border-t border-border/50 space-y-2 bg-card">
            <Button
              variant="outline"
              className="w-full"
              onClick={handleSaveDraft}
              disabled={waypoints.length < 2}
            >
              <Save className="w-4 h-4 mr-2" />
              Save Draft Route
            </Button>
            <Button
              className="w-full"
              onClick={handleNext}
              disabled={waypoints.length < 2}
            >
              Next → Generate AI Analysis
              <ArrowRight className="w-4 h-4 ml-2" />
            </Button>
          </div>
        </div>

        {/* Map Area */}
        <div className="flex-1 relative">
          <div ref={mapContainer} className="absolute inset-0" />
          
          {/* Layer Toggle Panel */}
          <LayerTogglePanel
            layersVisible={layersVisible}
            onToggleLayer={(layer) =>
              setLayersVisible((prev) => ({
                ...prev,
                [layer]: !prev[layer],
              }))
            }
          />
        </div>
      </div>
    </div>
  );
}

