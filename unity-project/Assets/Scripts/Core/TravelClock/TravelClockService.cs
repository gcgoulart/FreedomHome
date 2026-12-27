using System;
using System.Collections.Generic;
using FreedomHome.Core.SaveSync;
using FreedomHome.Services.APIs;
using UnityEngine;

namespace FreedomHome.Core.TravelClock
{
    public struct TravelSnapshot
    {
        public bool isTraveling;
        public bool pausedForLowFuel;
        public double latitude;
        public double longitude;
        public double headingDegrees;
        public double progress01;
        public double remainingKm;
        public double remainingSeconds;
    }

    public sealed class TravelClockService
    {
        public const double DucatoKmPerLiter = 9.5;
        public const double MechanicsWearPerKm = 0.08; // ~8% per 100 km
        public const float LowFuelReserveThresholdPercent = 20f;

        private readonly GameSaveData _save;
        private double[] _cumulativeMeters;
        private bool _lowFuelAlertSentThisTrip;

        /// <summary>1.0 = exact real-world clock. Can be increased temporarily in dev preview.</summary>
        public double DebugTimeScale { get; set; } = 1.0;

        public event Action<string> OnLowFuelReserveAlert;
        public event Action<string> OnTripArrived;

        public TravelClockService(GameSaveData save)
        {
            _save = save;
            RebuildSegmentCache();
        }

        public bool CanStartTrip(CityInfo destination, out string reason)
        {
            if (_save.vehicle.fuelLiters <= 2.0f)
            {
                reason = "Tanque vazio. Abasteça com Moedas de Estrada antes de pegar a rodovia.";
                return false;
            }
            if (destination.requiresHighMechanics && _save.vehicle.mechanicsHealth < 55f)
            {
                reason = $"Subir para {destination.name} exige revisão em dia (mínimo 55% de mecânica). Use Fichas de Oficina.";
                return false;
            }
            if (_save.vehicle.mechanicsHealth < 20f)
            {
                reason = "A Ducato precisa de revisão preventiva com Fichas de Oficina antes de seguir viagem.";
                return false;
            }
            reason = "";
            return true;
        }

        public void StartTrip(CityInfo origin, CityInfo destination, RouteCalculationResult route)
        {
            var trip = _save.activeTrip;
            trip.isTraveling = true;
            trip.pausedForLowFuel = false;
            trip.originCityId = origin.id;
            trip.originCityName = origin.name;
            trip.destinationCityId = destination.id;
            trip.destinationCityName = destination.name;
            trip.departureUtcTicks = DateTime.UtcNow.Ticks;
            trip.totalDistanceMeters = Math.Max(100.0, route.distanceMeters);
            trip.totalDurationSeconds = Math.Max(10.0, route.durationSeconds);
            trip.distanceConsumedMeters = 0.0;
            trip.waypoints = new List<GeoPoint>(route.waypoints);
            _lowFuelAlertSentThisTrip = false;

            RebuildSegmentCache();
            GameSaveStore.Save(_save);
        }

        public TravelSnapshot EvaluateNow()
        {
            var trip = _save.activeTrip;
            if (!trip.isTraveling || trip.waypoints == null || trip.waypoints.Count < 2)
            {
                return new TravelSnapshot
                {
                    isTraveling = false,
                    pausedForLowFuel = trip.pausedForLowFuel,
                    latitude = _save.currentLatitude,
                    longitude = _save.currentLongitude,
                    headingDegrees = trip.headingDegrees,
                    progress01 = 0.0,
                    remainingKm = 0.0,
                    remainingSeconds = 0.0
                };
            }

            if (_cumulativeMeters == null || _cumulativeMeters.Length != trip.waypoints.Count)
            {
                RebuildSegmentCache();
            }

            if (trip.pausedForLowFuel)
            {
                return new TravelSnapshot
                {
                    isTraveling = true,
                    pausedForLowFuel = true,
                    latitude = _save.currentLatitude,
                    longitude = _save.currentLongitude,
                    headingDegrees = trip.headingDegrees,
                    progress01 = Math.Clamp(trip.distanceConsumedMeters / Math.Max(1.0, trip.totalDistanceMeters), 0.0, 1.0),
                    remainingKm = Math.Max(0.0, (trip.totalDistanceMeters - trip.distanceConsumedMeters) / 1000.0),
                    remainingSeconds = Math.Max(0.0, trip.totalDurationSeconds * (1.0 - trip.distanceConsumedMeters / Math.Max(1.0, trip.totalDistanceMeters)))
                };
            }

            // Pure UTC timestamp math (works even when app was closed for hours!)
            double elapsedSeconds = (DateTime.UtcNow.Ticks - trip.departureUtcTicks) / 10000000.0;
            elapsedSeconds = Math.Max(0.0, elapsedSeconds * Math.Max(1.0, DebugTimeScale));

            double targetProgress = Math.Clamp(elapsedSeconds / Math.Max(1.0, trip.totalDurationSeconds), 0.0, 1.0);
            double targetDistanceMeters = targetProgress * trip.totalDistanceMeters;
            double deltaMeters = Math.Max(0.0, targetDistanceMeters - trip.distanceConsumedMeters);

            if (deltaMeters > 0.5)
            {
                double deltaKm = deltaMeters / 1000.0;
                double fuelNeeded = deltaKm / DucatoKmPerLiter;

                if (fuelNeeded >= _save.vehicle.fuelLiters)
                {
                    // Park safely at the exact point where reserve empties (never breaks or teleports back)
                    double affordableKm = _save.vehicle.fuelLiters * DucatoKmPerLiter;
                    double affordableMeters = affordableKm * 1000.0;
                    trip.distanceConsumedMeters = Math.Min(trip.totalDistanceMeters, trip.distanceConsumedMeters + affordableMeters);
                    _save.vehicle.totalKmDriven += affordableKm;
                    _save.vehicle.fuelLiters = 0f;
                    _save.vehicle.mechanicsHealth = Mathf.Max(5f, _save.vehicle.mechanicsHealth - (float)(affordableKm * MechanicsWearPerKm));
                    trip.pausedForLowFuel = true;
                    OnLowFuelReserveAlert?.Invoke("A Ducato encostou em segurança em um posto da rota. Abasteça para continuar.");
                    GameSaveStore.Save(_save);
                }
                else
                {
                    trip.distanceConsumedMeters = targetDistanceMeters;
                    _save.vehicle.totalKmDriven += deltaKm;
                    _save.vehicle.fuelLiters = Mathf.Max(0f, _save.vehicle.fuelLiters - (float)fuelNeeded);
                    _save.vehicle.mechanicsHealth = Mathf.Max(5f, _save.vehicle.mechanicsHealth - (float)(deltaKm * MechanicsWearPerKm));

                    float fuelPct = (_save.vehicle.fuelLiters / Mathf.Max(1f, _save.vehicle.fuelCapacityLiters)) * 100f;
                    if (!_lowFuelAlertSentThisTrip && fuelPct <= LowFuelReserveThresholdPercent)
                    {
                        _lowFuelAlertSentThisTrip = true;
                        OnLowFuelReserveAlert?.Invoke("Tanque na reserva (20%) próximo a um posto real na rota. Abasteça quando puder.");
                    }
                }
            }

            double actualProgress = Math.Clamp(trip.distanceConsumedMeters / Math.Max(1.0, trip.totalDistanceMeters), 0.0, 1.0);
            InterpolateAlongPolyline(actualProgress, out double lat, out double lon, out double heading);

            _save.currentLatitude = lat;
            _save.currentLongitude = lon;
            trip.headingDegrees = heading;

            // Arrival check
            if (!trip.pausedForLowFuel && actualProgress >= 0.999)
            {
                string arrivedCityName = trip.destinationCityName;
                string arrivedCityId = trip.destinationCityId;
                var destInfo = SaoPauloCitiesCatalog.FindById(arrivedCityId);

                trip.isTraveling = false;
                trip.pausedForLowFuel = false;
                _save.currentCityId = arrivedCityId;
                _save.currentCityName = arrivedCityName;
                _save.currentHeight = destInfo.approxHeight;
                if (!_save.visitedCityIds.Contains(arrivedCityId))
                {
                    _save.visitedCityIds.Add(arrivedCityId);
                }

                GameSaveStore.Save(_save);
                OnTripArrived?.Invoke(arrivedCityName);
            }

            return new TravelSnapshot
            {
                isTraveling = trip.isTraveling,
                pausedForLowFuel = trip.pausedForLowFuel,
                latitude = lat,
                longitude = lon,
                headingDegrees = heading,
                progress01 = actualProgress,
                remainingKm = Math.Max(0.0, (trip.totalDistanceMeters - trip.distanceConsumedMeters) / 1000.0),
                remainingSeconds = Math.Max(0.0, trip.totalDurationSeconds * (1.0 - actualProgress))
            };
        }

        private void RebuildSegmentCache()
        {
            var pts = _save.activeTrip?.waypoints;
            if (pts == null || pts.Count < 2)
            {
                _cumulativeMeters = null;
                return;
            }

            _cumulativeMeters = new double[pts.Count];
            _cumulativeMeters[0] = 0.0;
            for (int i = 1; i < pts.Count; i++)
            {
                _cumulativeMeters[i] = _cumulativeMeters[i - 1] + HaversineMeters(
                    pts[i - 1].latitude, pts[i - 1].longitude,
                    pts[i].latitude, pts[i].longitude
                );
            }
        }

        private void InterpolateAlongPolyline(double progress01, out double lat, out double lon, out double headingDeg)
        {
            var pts = _save.activeTrip.waypoints;
            double totalPolyMeters = _cumulativeMeters[_cumulativeMeters.Length - 1];
            double target = Math.Clamp(progress01, 0.0, 1.0) * totalPolyMeters;

            int seg = 0;
            while (seg < _cumulativeMeters.Length - 2 && _cumulativeMeters[seg + 1] < target)
            {
                seg++;
            }

            double segStart = _cumulativeMeters[seg];
            double segEnd = _cumulativeMeters[seg + 1];
            double t = (segEnd > segStart) ? Math.Clamp((target - segStart) / (segEnd - segStart), 0.0, 1.0) : 0.0;

            var a = pts[seg];
            var b = pts[seg + 1];
            lat = a.latitude + (b.latitude - a.latitude) * t;
            lon = a.longitude + (b.longitude - a.longitude) * t;
            headingDeg = ComputeBearingDegrees(a.latitude, a.longitude, b.latitude, b.longitude);
        }

        public static double HaversineMeters(double lat1, double lon1, double lat2, double lon2)
        {
            const double R = 6371000.0;
            double dLat = (lat2 - lat1) * Math.PI / 180.0;
            double dLon = (lon2 - lon1) * Math.PI / 180.0;
            double a = Math.Sin(dLat / 2.0) * Math.Sin(dLat / 2.0) +
                       Math.Cos(lat1 * Math.PI / 180.0) * Math.Cos(lat2 * Math.PI / 180.0) *
                       Math.Sin(dLon / 2.0) * Math.Sin(dLon / 2.0);
            return 2.0 * R * Math.Atan2(Math.Sqrt(a), Math.Sqrt(1.0 - a));
        }

        public static double ComputeBearingDegrees(double lat1, double lon1, double lat2, double lon2)
        {
            double phi1 = lat1 * Math.PI / 180.0;
            double phi2 = lat2 * Math.PI / 180.0;
            double dLon = (lon2 - lon1) * Math.PI / 180.0;
            double y = Math.Sin(dLon) * Math.Cos(phi2);
            double x = Math.Cos(phi1) * Math.Sin(phi2) - Math.Sin(phi1) * Math.Cos(phi2) * Math.Cos(dLon);
            double brng = Math.Atan2(y, x) * 180.0 / Math.PI;
            return (brng + 360.0) % 360.0;
        }
    }
}
