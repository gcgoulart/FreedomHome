using System.IO;
using CesiumForUnity;
using FreedomHome.Core;
using FreedomHome.Map.Cesium;
using FreedomHome.Map.CityVisuals;
using FreedomHome.Services.APIs;
using FreedomHome.UI;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.InputSystem.UI;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;

namespace FreedomHome.Editor.UnityMCP
{
    public static class MainWorldSceneBuilder
    {
        public static string BuildPhase1SaoPauloScene(string scenePath)
        {
            var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
            var keys = ApiKeysProvider.LoadSync();

            // 1. Directional Sun Light + Atmosphere Controller (Cities: Skylines 2 Golden Hour default)
            var sunGo = new GameObject("Sun_DirectionalLight");
            var sun = sunGo.AddComponent<Light>();
            sun.type = LightType.Directional;
            sun.color = new Color(1.0f, 0.78f, 0.54f, 1f);
            sun.intensity = 2.6f;
            sun.shadows = LightShadows.Soft;
            sun.shadowStrength = 0.85f;
            sunGo.transform.eulerAngles = new Vector3(16f, -122f, 0f);
            RenderSettings.sun = sun;

            var skyMat = AssetDatabase.LoadAssetAtPath<Material>("Assets/Materials/GoldenHourSkybox.mat");
            if (skyMat == null)
            {
                skyMat = new Material(Shader.Find("Skybox/Procedural"));
                Directory.CreateDirectory(Path.Combine(Application.dataPath, "Materials"));
                AssetDatabase.CreateAsset(skyMat, "Assets/Materials/GoldenHourSkybox.mat");
            }
            RenderSettings.skybox = skyMat;

            // 2. Lean Mobile URP Volume (ACES + Color Adjustments + Bloom + optional Tilt-Shift DoF)
            var volGo = new GameObject("URP_GlobalVolume_CitiesStyle");
            var vol = volGo.AddComponent<Volume>();
            vol.isGlobal = true;
            var profile = AssetDatabase.LoadAssetAtPath<VolumeProfile>("Assets/Settings/CitiesStyleVolumeProfile.asset");
            if (profile == null)
            {
                profile = ScriptableObject.CreateInstance<VolumeProfile>();
                Directory.CreateDirectory(Path.Combine(Application.dataPath, "Settings"));
                AssetDatabase.CreateAsset(profile, "Assets/Settings/CitiesStyleVolumeProfile.asset");
            }
            vol.sharedProfile = profile;

            var atmo = volGo.AddComponent<AtmosphereAndTimeController>();
            atmo.sunLight = sun;
            atmo.globalVolume = vol;
            atmo.proceduralSkybox = skyMat;
            atmo.mode = TimePresetMode.GoldenHour;
            atmo.ApplyAtmosphere();

            // 3. CesiumGeoreference centered on Sao Paulo (Av. Paulista roadway in front of MASP, clear corridor)
            var geoGo = new GameObject("CesiumGeoreference");
            var georef = geoGo.AddComponent<CesiumGeoreference>();
            georef.SetOriginLongitudeLatitudeHeight(-46.655640, -23.561140, 815.0);

            // 3a. Cesium World Terrain (real relief) + Bing Maps Aerial (crisp roads/parks)
            // Security: leave ionAccessToken blank and tilesets disabled in serialized scene;
            // CesiumWorldController injects the local token in Awake() and enables tilesets with zero 401 calls.
            var terrainGo = new GameObject("CesiumWorldTerrain");
            terrainGo.transform.SetParent(geoGo.transform, false);
            var terrainTileset = terrainGo.AddComponent<Cesium3DTileset>();
            terrainTileset.enabled = false;
            terrainTileset.ionAssetID = 1;
            terrainTileset.ionAccessToken = "";
            terrainTileset.createPhysicsMeshes = true;
            terrainTileset.maximumScreenSpaceError = 16f;

            var rasterOverlay = terrainGo.AddComponent<CesiumIonRasterOverlay>();
            rasterOverlay.enabled = false;
            rasterOverlay.ionAssetID = 2; // Bing Maps Aerial
            rasterOverlay.ionAccessToken = "";

            // 3b. Cesium OSM Buildings with our procedural PBR Cities: Skylines 2 shader!
            var osmMatPath = "Assets/Materials/OSMBuildings_CitiesStyle.mat";
            var osmMat = AssetDatabase.LoadAssetAtPath<Material>(osmMatPath);
            var bldgShader = Shader.Find("FreedomHome/CityBuildingProceduralURP");
            if (osmMat == null && bldgShader != null)
            {
                osmMat = new Material(bldgShader);
                osmMat.SetColor("_BaseColor", new Color(0.82f, 0.80f, 0.77f, 1f));
                osmMat.SetColor("_RoofColor", new Color(0.38f, 0.40f, 0.44f, 1f));
                osmMat.SetFloat("_NightFactor", 0.58f);
                osmMat.SetFloat("_EmissiveStrength", 1.9f);
                osmMat.enableInstancing = true;
                AssetDatabase.CreateAsset(osmMat, osmMatPath);
            }

            var bldgGo = new GameObject("CesiumOSMBuildings");
            bldgGo.transform.SetParent(geoGo.transform, false);
            var bldgTileset = bldgGo.AddComponent<Cesium3DTileset>();
            bldgTileset.enabled = false;
            bldgTileset.ionAssetID = 96188;
            bldgTileset.ionAccessToken = "";
            bldgTileset.createPhysicsMeshes = false;
            bldgTileset.maximumScreenSpaceError = 18f;
            if (osmMat != null)
            {
                bldgTileset.opaqueMaterial = osmMat;
            }

            // 4. Real Fiat Ducato 2015 Prefab anchored at (0,0,0)
            GameObject vanRoot;
            var ducatoPrefab = AssetDatabase.LoadAssetAtPath<GameObject>("Assets/Prefabs/Motorhome_Ducato2015.prefab");
            if (ducatoPrefab != null)
            {
                vanRoot = (GameObject)PrefabUtility.InstantiatePrefab(ducatoPrefab);
                vanRoot.name = "Motorhome_Ducato2015";
            }
            else
            {
                vanRoot = new GameObject("Motorhome_Ducato2015");
            }
            vanRoot.transform.position = Vector3.zero;
            vanRoot.transform.rotation = Quaternion.identity;

            // 5. Real Highway Route LineRenderer
            var routeGo = new GameObject("RoutePath_Line");
            var lr = routeGo.AddComponent<LineRenderer>();
            lr.useWorldSpace = true;
            lr.startWidth = 4.5f;
            lr.endWidth = 4.5f;
            lr.numCornerVertices = 4;
            lr.numCapVertices = 4;
            var lineShader = Shader.Find("Universal Render Pipeline/Unlit") ?? Shader.Find("Sprites/Default");
            var lineMat = new Material(lineShader);
            lineMat.color = new Color(0.22f, 0.78f, 1.0f, 0.95f);
            AssetDatabase.CreateAsset(lineMat, "Assets/Materials/RouteLine_Cyan.mat");
            lr.sharedMaterial = lineMat;

            // 6. Cities: Skylines 2 Aerial Camera (42 deg pitch, orbit/zoom/responsive FOV)
            var camGo = new GameObject("Main Camera");
            camGo.tag = "MainCamera";
            var cam = camGo.AddComponent<Camera>();
            cam.fieldOfView = 40f;
            cam.nearClipPlane = 0.4f;
            cam.farClipPlane = 25000f;
            cam.allowHDR = true;
            cam.allowMSAA = true;

            var camData = camGo.AddComponent<UniversalAdditionalCameraData>();
            camData.renderPostProcessing = true;
            camData.antialiasing = AntialiasingMode.SubpixelMorphologicalAntiAliasing;

            var aerialCam = camGo.AddComponent<AerialMapCameraController>();
            aerialCam.followTarget = vanRoot.transform;
            aerialCam.pitchDegrees = 34f;
            aerialCam.yawDegrees = -48f;
            aerialCam.distance = 44f;

            camGo.AddComponent<AudioListener>();
            // Initial editor preview transform matching aerial controller along Av. Paulista corridor
            Quaternion camRot = Quaternion.Euler(34f, -48f, 0f);
            camGo.transform.position = new Vector3(0f, 1.4f, 0f) + camRot * new Vector3(0f, 0f, -44f);
            camGo.transform.LookAt(new Vector3(0f, 1.4f, 0f));

            // 7. Managers & Mobile HUD
            var mgrGo = new GameObject("FreedomHome_Manager");
            var worldCtrl = mgrGo.AddComponent<CesiumWorldController>();
            worldCtrl.georeference = georef;
            worldCtrl.terrainTileset = terrainTileset;
            worldCtrl.terrainOverlay = rasterOverlay;
            worldCtrl.osmBuildingsTileset = bldgTileset;
            worldCtrl.osmBuildingMaterial = osmMat;
            worldCtrl.motorhomeRoot = vanRoot.transform;
            worldCtrl.routeLineRenderer = lr;

            var gameMgr = mgrGo.AddComponent<FreedomHomeGameManager>();
            gameMgr.worldController = worldCtrl;
            gameMgr.aerialCamera = aerialCam;
            gameMgr.atmosphere = atmo;

            var hud = mgrGo.AddComponent<FreedomHomeHUD>();
            hud.gameManager = gameMgr;

            // 8. EventSystem with InputSystemUIInputModule (Unity 6 Input System)
            var esGo = new GameObject("EventSystem");
            esGo.AddComponent<EventSystem>();
            esGo.AddComponent<InputSystemUIInputModule>();

            // Save & register as primary scene in Build Settings
            string dir = Path.GetDirectoryName(scenePath);
            if (!string.IsNullOrEmpty(dir))
            {
                Directory.CreateDirectory(Path.Combine(Application.dataPath, "..", dir));
            }
            EditorSceneManager.SaveScene(scene, scenePath);
            EditorBuildSettings.scenes = new[]
            {
                new EditorBuildSettingsScene(scenePath, true),
                new EditorBuildSettingsScene("Assets/Scenes/SunsetTest.unity", false)
            };
            AssetDatabase.SaveAssets();

            return UnityMCPJson.Ok(
                "{\"scenePath\":" + UnityMCPJson.Quote(scenePath) +
                ",\"cesiumConfigured\":true" +
                ",\"startOrigin\":\"Sao Paulo (Av. Paulista)\"" +
                ",\"hasCesiumToken\":" + (!string.IsNullOrEmpty(keys.cesiumIonAccessToken) ? "true" : "false") + "}"
            );
        }
    }
}
