using System;
using System.Collections.Generic;
using CesiumForUnity;
using FreedomHome.Core.SaveSync;
using FreedomHome.Services.APIs;
using UnityEngine;

namespace FreedomHome.Map.Cesium
{
    public sealed class CesiumWorldController : MonoBehaviour
    {
        public CesiumGeoreference georeference;
        public Cesium3DTileset terrainTileset;
        public CesiumIonRasterOverlay terrainOverlay;
        public Cesium3DTileset osmBuildingsTileset;
        public Material osmBuildingMaterial;

        public Transform motorhomeRoot;
        public LineRenderer routeLineRenderer;

        [Header("Grounding")]
        public float raycastStartHeight = 450f;
        public float raycastMaxDistance = 1200f;
        public float groundSmoothSpeed = 10f;

        private double _currentLat = -23.561414;
        private double _currentLon = -46.655881;
        private double _currentHeight = 811.0;
        private float _targetHeadingDeg;
        private List<GeoPoint> _activeRoutePoints;
        private bool _hasSnappedGroundOnce;
        private float _routeRefreshTimer;
        private bool _tokensInitialized;
        private float _loadLogTimer;
        private int _logCount;
        private CesiumIonServer _runtimeIonServer;

        private void Awake()
        {
            Cesium3DTileset.OnCesium3DTilesetLoadFailure -= OnTilesetFailure;
            Cesium3DTileset.OnCesium3DTilesetLoadFailure += OnTilesetFailure;
            InitializeTokensAndTilesets();
        }

        private void OnDestroy()
        {
            Cesium3DTileset.OnCesium3DTilesetLoadFailure -= OnTilesetFailure;
            if (_runtimeIonServer != null)
            {
                Destroy(_runtimeIonServer);
            }
        }

        private void OnTilesetFailure(Cesium3DTilesetLoadFailureDetails details)
        {
            Debug.LogError($"[CesiumWorldController] Tileset load failure ({details.tileset?.name}): {details.message} (HTTP {details.httpStatusCode})");
        }

        public void InitializeTokensAndTilesets()
        {
            if (_tokensInitialized) return;
            var keys = ApiKeysProvider.LoadSync();
            string token = keys.cesiumIonAccessToken;

            if (string.IsNullOrEmpty(token))
            {
                Debug.LogWarning("[CesiumWorldController] Cesium ion token is empty in api-keys.local.json.");
                return;
            }
            _tokensInitialized = true;

            // Create in-memory CesiumIonServer so credentials are NEVER serialized into scene assets or Git!
            _runtimeIonServer = ScriptableObject.CreateInstance<CesiumIonServer>();
            _runtimeIonServer.hideFlags = HideFlags.HideAndDontSave;
            _runtimeIonServer.serverUrl = "https://ion.cesium.com";
            _runtimeIonServer.apiUrl = "https://api.cesium.com";
            _runtimeIonServer.defaultIonAccessToken = token;

            if (terrainTileset != null)
            {
                terrainTileset.tilesetSource = CesiumDataSource.FromCesiumIon;
                terrainTileset.ionServer = _runtimeIonServer;
                terrainTileset.ionAssetID = 1; // Cesium World Terrain
                terrainTileset.ionAccessToken = token;
                terrainTileset.createPhysicsMeshes = true;
                terrainTileset.maximumScreenSpaceError = 16f;
                terrainTileset.enableFrustumCulling = false; // Zero holes during 360 orbit or Portrait<->Landscape rotation
                terrainTileset.forbidHoles = true;
                terrainTileset.enabled = true;
                terrainTileset.RecreateTileset();
            }

            if (terrainOverlay != null)
            {
                terrainOverlay.enabled = false;
                terrainOverlay.ionServer = _runtimeIonServer;
                terrainOverlay.ionAssetID = 2; // Bing Maps Aerial (crisp roads, parks, relief)
                terrainOverlay.ionAccessToken = token;
                terrainOverlay.enabled = true;
            }

            if (osmBuildingsTileset != null)
            {
                osmBuildingsTileset.tilesetSource = CesiumDataSource.FromCesiumIon;
                osmBuildingsTileset.ionServer = _runtimeIonServer;
                osmBuildingsTileset.ionAssetID = 96188; // Cesium OSM Buildings
                osmBuildingsTileset.ionAccessToken = token;
                osmBuildingsTileset.createPhysicsMeshes = false;
                osmBuildingsTileset.maximumScreenSpaceError = 16f;
                osmBuildingsTileset.enableFrustumCulling = false;
                if (osmBuildingMaterial != null)
                {
                    osmBuildingsTileset.opaqueMaterial = osmBuildingMaterial;
                }
                osmBuildingsTileset.enabled = true;
                osmBuildingsTileset.RecreateTileset();
            }

            Debug.Log("[CesiumWorldController] Cesium World Terrain (1), Bing Aerial (2) and OSM Buildings (96188) started with runtime CesiumIonServer.");
        }

        public void SetVehicleGeoPosition(double latitude, double longitude, double approxHeight, float headingDeg)
        {
            _currentLat = latitude;
            _currentLon = longitude;
            _currentHeight = approxHeight;
            _targetHeadingDeg = headingDeg;

            if (georeference != null)
            {
                georeference.SetOriginLongitudeLatitudeHeight(_currentLon, _currentLat, _currentHeight);
            }

            if (motorhomeRoot != null)
            {
                Vector3 pos = motorhomeRoot.position;
                pos.x = 0f;
                pos.z = 0f;
                motorhomeRoot.position = pos;
                motorhomeRoot.rotation = Quaternion.Euler(0f, _targetHeadingDeg, 0f);
            }

            _hasSnappedGroundOnce = false;
            RefreshRouteLinePositions();
        }

        public void DrawRoutePolyline(List<GeoPoint> waypoints)
        {
            _activeRoutePoints = waypoints;
            RefreshRouteLinePositions();
        }

        public void ClearRouteLine()
        {
            _activeRoutePoints = null;
            if (routeLineRenderer != null)
            {
                routeLineRenderer.positionCount = 0;
            }
        }

        private void Update()
        {
            UpdateVehicleGroundSnap();

            _loadLogTimer += Time.deltaTime;
            if (_loadLogTimer >= 3f && _logCount < 10)
            {
                _loadLogTimer = 0f;
                _logCount++;
                float tProg = terrainTileset != null ? terrainTileset.ComputeLoadProgress() : -1f;
                float bProg = osmBuildingsTileset != null ? osmBuildingsTileset.ComputeLoadProgress() : -1f;
                int tChildren = terrainTileset != null ? terrainTileset.transform.childCount : 0;
                int bChildren = osmBuildingsTileset != null ? osmBuildingsTileset.transform.childCount : 0;
                Debug.Log($"[CesiumWorldController] Status #{_logCount}: Terrain={tProg:F0}% ({tChildren} tiles), OSMBuildings={bProg:F0}% ({bChildren} tiles), GroundSnapped={_hasSnappedGroundOnce}, VanY={(motorhomeRoot != null ? motorhomeRoot.position.y : 0f):F2}");
            }

            if (_activeRoutePoints != null && _activeRoutePoints.Count >= 2)
            {
                _routeRefreshTimer += Time.deltaTime;
                if (_routeRefreshTimer >= 0.75f)
                {
                    _routeRefreshTimer = 0f;
                    RefreshRouteLinePositions();
                }
            }
        }

        private void UpdateVehicleGroundSnap()
        {
            if (motorhomeRoot == null) return;

            Vector3 origin = new Vector3(0f, raycastStartHeight, 0f);
            var hits = Physics.RaycastAll(origin, Vector3.down, raycastMaxDistance);
            float bestY = float.MinValue;
            bool foundTerrain = false;

            foreach (var h in hits)
            {
                if (h.collider == null) continue;
                if (h.collider.transform.IsChildOf(motorhomeRoot)) continue;
                if (h.point.y > bestY)
                {
                    bestY = h.point.y;
                    foundTerrain = true;
                }
            }

            if (foundTerrain)
            {
                Vector3 pos = motorhomeRoot.position;
                pos.x = 0f;
                pos.z = 0f;
                pos.y = _hasSnappedGroundOnce
                    ? Mathf.Lerp(pos.y, bestY + 0.04f, Time.deltaTime * groundSmoothSpeed)
                    : bestY + 0.04f;
                motorhomeRoot.position = pos;
                _hasSnappedGroundOnce = true;
            }
        }

        private void RefreshRouteLinePositions()
        {
            if (routeLineRenderer == null) return;
            if (_activeRoutePoints == null || _activeRoutePoints.Count < 2)
            {
                routeLineRenderer.positionCount = 0;
                return;
            }

            double cosLat = Math.Cos(_currentLat * Math.PI / 180.0);
            float baseY = motorhomeRoot != null ? motorhomeRoot.position.y + 1.2f : 1.2f;

            var visible = new List<Vector3>(_activeRoutePoints.Count);
            for (int i = 0; i < _activeRoutePoints.Count; i++)
            {
                var p = _activeRoutePoints[i];
                float eastX = (float)((p.longitude - _currentLon) * cosLat * 111320.0);
                float northZ = (float)((p.latitude - _currentLat) * 110540.0);

                if (eastX * eastX + northZ * northZ > 12000f * 12000f) continue;

                float y = baseY;
                if (Mathf.Abs(eastX) < 1200f && Mathf.Abs(northZ) < 1200f)
                {
                    if (Physics.Raycast(new Vector3(eastX, baseY + 220f, northZ), Vector3.down, out var hit, 500f))
                    {
                        if (motorhomeRoot == null || !hit.collider.transform.IsChildOf(motorhomeRoot))
                        {
                            y = hit.point.y + 1.1f;
                        }
                    }
                }
                visible.Add(new Vector3(eastX, y, northZ));
            }

            routeLineRenderer.positionCount = visible.Count;
            if (visible.Count > 0)
            {
                routeLineRenderer.SetPositions(visible.ToArray());
            }
        }
    }
}
