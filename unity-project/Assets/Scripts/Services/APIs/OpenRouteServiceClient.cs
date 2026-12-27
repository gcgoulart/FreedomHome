using System;
using System.Collections;
using System.Collections.Generic;
using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;
using FreedomHome.Core.SaveSync;
using UnityEngine;
using UnityEngine.Networking;

namespace FreedomHome.Services.APIs
{
    public sealed class RouteCalculationResult
    {
        public bool success;
        public string providerUsed;
        public string error;
        public double distanceMeters;
        public double durationSeconds;
        public List<GeoPoint> waypoints = new List<GeoPoint>();
    }

    public static class OpenRouteServiceClient
    {
        private const string HeiGitOrsUrl = "https://api.heigit.org/openrouteservice/v2/directions/driving-car/geojson";

        public static IEnumerator CalculateRoute(
            double startLat,
            double startLon,
            double endLat,
            double endLon,
            Action<RouteCalculationResult> onCompleted)
        {
            var keys = ApiKeysProvider.LoadSync();
            if (!string.IsNullOrEmpty(keys.openRouteServiceApiKey))
            {
                var orsResult = new RouteCalculationResult();
                yield return QueryHeiGitOrs(keys.openRouteServiceApiKey, startLat, startLon, endLat, endLon, orsResult);
                if (orsResult.success && orsResult.waypoints.Count >= 2)
                {
                    onCompleted?.Invoke(orsResult);
                    yield break;
                }
                Debug.LogWarning($"[OpenRouteServiceClient] ORS failed ({orsResult.error}), falling back to OSRM.");
            }

            var osrmResult = new RouteCalculationResult();
            yield return QueryOsrmFallback(startLat, startLon, endLat, endLon, osrmResult);
            onCompleted?.Invoke(osrmResult);
        }

        private static IEnumerator QueryHeiGitOrs(
            string apiKey,
            double startLat,
            double startLon,
            double endLat,
            double endLon,
            RouteCalculationResult result)
        {
            var inv = CultureInfo.InvariantCulture;
            string payload = string.Format(
                inv,
                "{{\"coordinates\":[[{0:F6},{1:F6}],[{2:F6},{3:F6}]]}}",
                startLon, startLat, endLon, endLat
            );

            using (var req = new UnityWebRequest(HeiGitOrsUrl, UnityWebRequest.kHttpVerbPOST))
            {
                byte[] bodyBytes = Encoding.UTF8.GetBytes(payload);
                req.uploadHandler = new UploadHandlerRaw(bodyBytes);
                req.downloadHandler = new DownloadHandlerBuffer();
                req.SetRequestHeader("Authorization", apiKey);
                req.SetRequestHeader("Content-Type", "application/json");
                req.timeout = 20;

                yield return req.SendWebRequest();

                if (req.result != UnityWebRequest.Result.Success)
                {
                    result.success = false;
                    result.error = $"HTTP {req.responseCode}: {req.error}";
                    yield break;
                }

                ParseGeoJsonRoute(req.downloadHandler.text, "OpenRouteService", result);
            }
        }

        private static IEnumerator QueryOsrmFallback(
            double startLat,
            double startLon,
            double endLat,
            double endLon,
            RouteCalculationResult result)
        {
            var inv = CultureInfo.InvariantCulture;
            string url = string.Format(
                inv,
                "https://router.project-osrm.org/route/v1/driving/{0:F6},{1:F6};{2:F6},{3:F6}?overview=full&geometries=geojson",
                startLon, startLat, endLon, endLat
            );

            using (var req = UnityWebRequest.Get(url))
            {
                req.timeout = 20;
                yield return req.SendWebRequest();

                if (req.result != UnityWebRequest.Result.Success)
                {
                    result.success = false;
                    result.error = $"OSRM fallback failed: {req.error}";
                    yield break;
                }

                ParseGeoJsonRoute(req.downloadHandler.text, "OSRM", result);
            }
        }

        private static void ParseGeoJsonRoute(string json, string provider, RouteCalculationResult result)
        {
            var inv = CultureInfo.InvariantCulture;

            var distMatch = Regex.Match(json, "\"distance\"\\s*:\\s*([0-9]+(?:\\.[0-9]+)?)");
            var durMatch = Regex.Match(json, "\"duration\"\\s*:\\s*([0-9]+(?:\\.[0-9]+)?)");
            if (!distMatch.Success || !durMatch.Success)
            {
                result.success = false;
                result.error = "Missing distance or duration in route response.";
                return;
            }

            result.distanceMeters = double.Parse(distMatch.Groups[1].Value, inv);
            result.durationSeconds = double.Parse(durMatch.Groups[1].Value, inv);

            int coordIdx = json.IndexOf("\"coordinates\"", StringComparison.Ordinal);
            if (coordIdx < 0)
            {
                result.success = false;
                result.error = "Missing coordinates array in route response.";
                return;
            }

            int startBracket = json.IndexOf('[', coordIdx);
            if (startBracket < 0)
            {
                result.success = false;
                result.error = "Malformed coordinates in route response.";
                return;
            }

            // Extract [lon, lat] pairs cleanly from the LineString coordinates block
            var pairMatches = Regex.Matches(
                json.Substring(startBracket),
                "\\[\\s*(-?[0-9]+(?:\\.[0-9]+)?)\\s*,\\s*(-?[0-9]+(?:\\.[0-9]+)?)(?:\\s*,\\s*-?[0-9]+(?:\\.[0-9]+)?)?\\s*\\]"
            );

            var rawPoints = new List<GeoPoint>(pairMatches.Count);
            foreach (Match m in pairMatches)
            {
                double lon = double.Parse(m.Groups[1].Value, inv);
                double lat = double.Parse(m.Groups[2].Value, inv);
                if (lat >= -90.0 && lat <= 90.0 && lon >= -180.0 && lon <= 180.0)
                {
                    rawPoints.Add(new GeoPoint(lat, lon));
                }
            }

            // Downsample gracefully if polyline is huge so save file stays nimble on mobile
            if (rawPoints.Count > 600)
            {
                int step = Mathf.CeilToInt(rawPoints.Count / 500f);
                var decimated = new List<GeoPoint>(520);
                for (int i = 0; i < rawPoints.Count; i += step) decimated.Add(rawPoints[i]);
                if (decimated[decimated.Count - 1].latitude != rawPoints[rawPoints.Count - 1].latitude ||
                    decimated[decimated.Count - 1].longitude != rawPoints[rawPoints.Count - 1].longitude)
                {
                    decimated.Add(rawPoints[rawPoints.Count - 1]);
                }
                result.waypoints = decimated;
            }
            else
            {
                result.waypoints = rawPoints;
            }

            result.providerUsed = provider;
            result.success = result.waypoints.Count >= 2;
            if (!result.success) result.error = "Could not extract valid polyline coordinates.";
        }
    }
}
