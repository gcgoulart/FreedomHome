using System.IO;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;

namespace FreedomHome.Editor.UnityMCP
{
    public static class SunsetTestSceneBuilder
    {
        public static string BuildScene(string scenePath)
        {
            var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);

            // 1. Atmospheric Golden Hour Lighting (Cities: Skylines 2 clean realism)
            RenderSettings.fog = true;
            RenderSettings.fogMode = FogMode.ExponentialSquared;
            RenderSettings.fogColor = new Color(0.83f, 0.65f, 0.50f, 1f);
            RenderSettings.fogDensity = 0.0065f;
            RenderSettings.ambientMode = AmbientMode.Trilight;
            RenderSettings.ambientSkyColor = new Color(0.38f, 0.52f, 0.74f, 1f);
            RenderSettings.ambientEquatorColor = new Color(0.78f, 0.56f, 0.38f, 1f);
            RenderSettings.ambientGroundColor = new Color(0.18f, 0.17f, 0.16f, 1f);

            // Procedural Skybox tuned for crisp golden hour horizon
            var skyMat = new Material(Shader.Find("Skybox/Procedural"));
            if (skyMat != null)
            {
                skyMat.SetFloat("_SunSize", 0.045f);
                skyMat.SetFloat("_SunSizeConvergence", 5.5f);
                skyMat.SetFloat("_AtmosphereThickness", 1.45f);
                skyMat.SetColor("_SkyTint", new Color(0.34f, 0.48f, 0.74f, 1f));
                skyMat.SetColor("_GroundColor", new Color(0.35f, 0.28f, 0.24f, 1f));
                skyMat.SetFloat("_Exposure", 1.1f);
                SaveMaterial(skyMat, "Assets/Materials/GoldenHourSkybox.mat");
                RenderSettings.skybox = skyMat;
            }

            // Directional Sun Light (low golden-hour angle for long crisp shadows)
            var sunGo = new GameObject("Sun_GoldenHour");
            var sun = sunGo.AddComponent<Light>();
            sun.type = LightType.Directional;
            sun.color = new Color(1.0f, 0.77f, 0.52f, 1f);
            sun.intensity = 2.6f;
            sun.shadows = LightShadows.Soft;
            sun.shadowStrength = 0.85f;
            sunGo.transform.eulerAngles = new Vector3(13f, -22f, 0f);
            RenderSettings.sun = sun;

            // 2. Lean Mobile URP Global Volume (ACES Tonemapping + Color Adjustments + subtle Bloom)
            var volGo = new GameObject("URP_GlobalVolume_CitiesStyle");
            var vol = volGo.AddComponent<Volume>();
            vol.isGlobal = true;
            var profile = ScriptableObject.CreateInstance<VolumeProfile>();

            var tone = profile.Add<Tonemapping>(true);
            tone.mode.overrideState = true;
            tone.mode.value = TonemappingMode.ACES;

            var colorAdj = profile.Add<ColorAdjustments>(true);
            colorAdj.postExposure.overrideState = true;
            colorAdj.postExposure.value = 0.05f;
            colorAdj.contrast.overrideState = true;
            colorAdj.contrast.value = 14f;
            colorAdj.saturation.overrideState = true;
            colorAdj.saturation.value = 10f;

            var bloom = profile.Add<Bloom>(true);
            bloom.threshold.overrideState = true;
            bloom.threshold.value = 1.05f;
            bloom.intensity.overrideState = true;
            bloom.intensity.value = 0.35f;
            bloom.scatter.overrideState = true;
            bloom.scatter.value = 0.60f;

            Directory.CreateDirectory(Path.Combine(Application.dataPath, "Settings"));
            var existingProfile = AssetDatabase.LoadAssetAtPath<VolumeProfile>("Assets/Settings/CitiesStyleVolumeProfile.asset");
            if (existingProfile != null) AssetDatabase.DeleteAsset("Assets/Settings/CitiesStyleVolumeProfile.asset");
            AssetDatabase.CreateAsset(profile, "Assets/Settings/CitiesStyleVolumeProfile.asset");
            vol.sharedProfile = profile;

            // 3. Environment root: Clean asphalt avenue + markings + sidewalk + urban blocks (Cities: Skylines 2 prototype)
            var envRoot = new GameObject("Environment_SunsetTest");
            var urpLit = Shader.Find("Universal Render Pipeline/Lit");

            var terrainMat = CreateLitMaterial("Assets/Materials/Ground_Clean.mat", urpLit, new Color(0.24f, 0.30f, 0.21f, 1f), 0.10f);
            var asphaltMat = CreateLitMaterial("Assets/Materials/Road_Asphalt.mat", urpLit, new Color(0.13f, 0.14f, 0.15f, 1f), 0.28f);
            var laneMat = CreateLitMaterial("Assets/Materials/Road_LaneYellow.mat", urpLit, new Color(0.92f, 0.72f, 0.16f, 1f), 0.20f);
            var edgeMat = CreateLitMaterial("Assets/Materials/Road_LaneWhite.mat", urpLit, new Color(0.86f, 0.87f, 0.89f, 1f), 0.20f);
            var curbMat = CreateLitMaterial("Assets/Materials/Sidewalk_Concrete.mat", urpLit, new Color(0.55f, 0.54f, 0.52f, 1f), 0.15f);
            var treeMat1 = CreateLitMaterial("Assets/Materials/Foliage_Clean1.mat", urpLit, new Color(0.18f, 0.30f, 0.15f, 1f), 0.08f);
            var treeMat2 = CreateLitMaterial("Assets/Materials/Foliage_Clean2.mat", urpLit, new Color(0.23f, 0.35f, 0.17f, 1f), 0.08f);
            var trunkMat = CreateLitMaterial("Assets/Materials/Wood_Trunk.mat", urpLit, new Color(0.24f, 0.18f, 0.12f, 1f), 0.08f);
            var poleMat = CreateLitMaterial("Assets/Materials/LampPole_Dark.mat", urpLit, new Color(0.18f, 0.19f, 0.21f, 1f), 0.45f);
            var lampGlowMat = CreateEmissiveMaterial("Assets/Materials/LampGlow_Warm.mat", urpLit, new Color(1.0f, 0.85f, 0.55f, 1f), 2.4f);

            // Ground plane
            CreateBox("Ground", envRoot.transform, new Vector3(0f, -0.5f, 40f), new Vector3(500f, 1f, 500f), terrainMat);

            // Clean two-lane asphalt road along +Z
            CreateBox("Highway_Asphalt", envRoot.transform, new Vector3(0f, 0.02f, 40f), new Vector3(9.6f, 0.04f, 400f), asphaltMat);
            CreateBox("Sidewalk_Left", envRoot.transform, new Vector3(-6.4f, 0.10f, 40f), new Vector3(3.2f, 0.20f, 400f), curbMat);
            CreateBox("Sidewalk_Right", envRoot.transform, new Vector3(6.4f, 0.10f, 40f), new Vector3(3.2f, 0.20f, 400f), curbMat);

            // White road edges + dashed yellow center line
            CreateBox("RoadEdge_Left", envRoot.transform, new Vector3(-4.2f, 0.045f, 40f), new Vector3(0.14f, 0.01f, 400f), edgeMat);
            CreateBox("RoadEdge_Right", envRoot.transform, new Vector3(4.2f, 0.045f, 40f), new Vector3(0.14f, 0.01f, 400f), edgeMat);
            for (int z = -80; z <= 220; z += 7)
            {
                CreateBox($"CenterDash_{z}", envRoot.transform, new Vector3(0f, 0.045f, z), new Vector3(0.14f, 0.01f, 3.2f), laneMat);
            }

            // Procedural PBR Buildings with warm amber emissive windows (Cities: Skylines 2 prototype)
            var bldgShader = Shader.Find("FreedomHome/CityBuildingProceduralURP") ?? urpLit;
            var bldgMatLight = CreateBuildingMaterial("Assets/Materials/CityBldg_Light.mat", bldgShader, new Color(0.76f, 0.75f, 0.72f, 1f));
            var bldgMatWarm = CreateBuildingMaterial("Assets/Materials/CityBldg_Warm.mat", bldgShader, new Color(0.68f, 0.64f, 0.59f, 1f));
            var bldgMatCool = CreateBuildingMaterial("Assets/Materials/CityBldg_Cool.mat", bldgShader, new Color(0.58f, 0.62f, 0.66f, 1f));
            Material[] bldgMats = { bldgMatLight, bldgMatWarm, bldgMatCool };

            var buildingsRoot = new GameObject("CityBlocks_OSMPrototype");
            buildingsRoot.transform.SetParent(envRoot.transform, false);

            var rng = new System.Random(2026);
            int idx = 0;
            for (int side = -1; side <= 1; side += 2)
            {
                for (int z = -20; z <= 180; z += 17)
                {
                    float width = 9f + (float)rng.NextDouble() * 7f;
                    float depth = 11f + (float)rng.NextDouble() * 5f;
                    float height = 10f + (float)rng.NextDouble() * 24f;
                    float x = side * (13.2f + width * 0.5f);
                    CreateBox($"Building_{idx}", buildingsRoot.transform, new Vector3(x, height * 0.5f, z), new Vector3(width, height, depth), bldgMats[idx % bldgMats.Length]);
                    idx++;

                    // Second skyline row behind
                    float h2 = 18f + (float)rng.NextDouble() * 38f;
                    float x2 = side * (31f + (float)rng.NextDouble() * 14f);
                    CreateBox($"Building_Back_{idx}", buildingsRoot.transform, new Vector3(x2, h2 * 0.5f, z + 6f), new Vector3(13f, h2, 13f), bldgMats[(idx + 1) % bldgMats.Length]);
                    idx++;
                }
            }

            // Layered stylized-realistic roadside trees + streetlamps (emissive only, zero extra realtime point lights!)
            var treesRoot = new GameObject("Trees_And_Lamps_Prototype");
            treesRoot.transform.SetParent(envRoot.transform, false);
            for (int side = -1; side <= 1; side += 2)
            {
                for (int z = -12; z <= 150; z += 14)
                {
                    var tree = new GameObject($"Tree_{side}_{z}");
                    tree.transform.SetParent(treesRoot.transform, false);
                    tree.transform.localPosition = new Vector3(side * 6.8f, 0.2f, z + 3f);

                    var trunk = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
                    trunk.name = "Trunk";
                    trunk.transform.SetParent(tree.transform, false);
                    trunk.transform.localPosition = new Vector3(0f, 1.25f, 0f);
                    trunk.transform.localScale = new Vector3(0.26f, 1.25f, 0.26f);
                    trunk.GetComponent<Renderer>().sharedMaterial = trunkMat;

                    // Multi-puff organic foliage canopy
                    var canopyMat = (z % 28 == 0) ? treeMat2 : treeMat1;
                    CreateSphere("Foliage_Main", tree.transform, new Vector3(0f, 3.2f, 0f), new Vector3(2.4f, 2.2f, 2.4f), canopyMat);
                    CreateSphere("Foliage_A", tree.transform, new Vector3(0.75f, 2.7f, 0.55f), new Vector3(1.6f, 1.5f, 1.6f), canopyMat);
                    CreateSphere("Foliage_B", tree.transform, new Vector3(-0.70f, 2.85f, -0.45f), new Vector3(1.7f, 1.6f, 1.7f), canopyMat);
                    CreateSphere("Foliage_Top", tree.transform, new Vector3(0.15f, 4.05f, -0.15f), new Vector3(1.5f, 1.3f, 1.5f), canopyMat);

                    // Streetlamp every 28m (emissive fixture only -> triggers subtle Bloom cleanly)
                    if ((z + 12) % 28 == 0)
                    {
                        var lamp = new GameObject($"StreetLamp_{side}_{z}");
                        lamp.transform.SetParent(treesRoot.transform, false);
                        lamp.transform.localPosition = new Vector3(side * 5.2f, 0.2f, z + 9f);
                        CreateBox("Pole", lamp.transform, new Vector3(0f, 3.0f, 0f), new Vector3(0.14f, 6.0f, 0.14f), poleMat);
                        CreateBox("Arm", lamp.transform, new Vector3(-side * 0.7f, 5.95f, 0f), new Vector3(1.5f, 0.10f, 0.12f), poleMat);
                        CreateBox("Fixture", lamp.transform, new Vector3(-side * 1.35f, 5.86f, 0f), new Vector3(0.45f, 0.08f, 0.24f), lampGlowMat);
                    }
                }
            }

            // 4. Instantiate real Fiat Ducato 2015 model, align along +Z road lane, and calibrate Blender KHR_lights_punctual!
            var vanRoot = new GameObject("Motorhome_Ducato2015");
            vanRoot.transform.position = new Vector3(2.15f, 0.04f, 0f); // Right lane moving toward +Z

            string ducatoAssetPath = "Assets/Models/Ducato/motorhome_ducato_2015_MTH-DUCATO15.glb";
            var ducatoAsset = AssetDatabase.LoadAssetAtPath<GameObject>(ducatoAssetPath);
            bool usedRealDucato = false;
            int calibratedLights = 0;
            Bounds vanBounds = new Bounds(new Vector3(2.15f, 1.3f, 0f), new Vector3(2.2f, 2.6f, 6.0f));

            if (ducatoAsset != null)
            {
                var inst = (GameObject)PrefabUtility.InstantiatePrefab(ducatoAsset);
                if (inst == null) inst = Object.Instantiate(ducatoAsset);
                inst.name = "Ducato_Model";
                inst.transform.SetParent(vanRoot.transform, false);
                inst.transform.localPosition = Vector3.zero;
                // GLB length is along X with front toward -X -> rotate +90 around Y so front faces +Z down the highway!
                inst.transform.localRotation = Quaternion.Euler(0f, 90f, 0f);

                // Calibrate imported interior KHR_lights_punctual lights (disabled in aerial view so they never blow out the road)
                var importedLights = inst.GetComponentsInChildren<Light>(true);
                foreach (var l in importedLights)
                {
                    l.intensity = Mathf.Clamp(l.intensity * 0.01f, 0.4f, 1.2f);
                    l.range = Mathf.Min(l.range, 3.2f);
                    l.enabled = false; // Enabled only when switching to Interior Cabin Camera
                    calibratedLights++;
                }

                // Ground model cleanly onto the asphalt surface
                var renderers = inst.GetComponentsInChildren<Renderer>();
                if (renderers.Length > 0)
                {
                    var b = renderers[0].bounds;
                    for (int i = 1; i < renderers.Length; i++) b.Encapsulate(renderers[i].bounds);
                    float liftY = 0.04f - b.min.y;
                    inst.transform.position += new Vector3(0f, liftY, 0f);
                    b.center += new Vector3(0f, liftY, 0f);
                    vanBounds = b;
                }

                // Save clean reusable Ducato prefab for Phase 1+
                Directory.CreateDirectory(Path.Combine(Application.dataPath, "Prefabs"));
                PrefabUtility.SaveAsPrefabAssetAndConnect(vanRoot, "Assets/Prefabs/Motorhome_Ducato2015.prefab", InteractionMode.AutomatedAction);
                usedRealDucato = true;
            }
            else
            {
                var fallback = CreateBox("Ducato_Placeholder", vanRoot.transform, new Vector3(0f, 1.3f, 0f), new Vector3(2.1f, 2.5f, 6.0f), edgeMat);
                vanBounds = fallback.GetComponent<Renderer>().bounds;
            }

            // 5. Aerial Camera in Cities: Skylines 2 angle (~36 degrees pitch, framing Ducato + boulevard + skyline + golden horizon)
            var camGo = new GameObject("Main Camera");
            camGo.tag = "MainCamera";
            var cam = camGo.AddComponent<Camera>();
            cam.fieldOfView = 42f;
            cam.nearClipPlane = 0.3f;
            cam.farClipPlane = 600f;
            cam.allowHDR = true;
            cam.allowMSAA = true;

            var camData = camGo.AddComponent<UniversalAdditionalCameraData>();
            camData.renderPostProcessing = true;
            camData.antialiasing = AntialiasingMode.SubpixelMorphologicalAntiAliasing;

            Vector3 focusPoint = vanBounds.center + new Vector3(-0.8f, 1.0f, 10.0f);
            camGo.transform.position = vanBounds.center + new Vector3(-9.5f, 10.5f, -13.5f);
            camGo.transform.LookAt(focusPoint);

            camGo.AddComponent<AudioListener>();

            // Save scene & set as build scene
            string dir = Path.GetDirectoryName(scenePath);
            if (!string.IsNullOrEmpty(dir))
            {
                Directory.CreateDirectory(Path.Combine(Application.dataPath, "..", dir));
            }
            EditorSceneManager.SaveScene(scene, scenePath);
            EditorBuildSettings.scenes = new[] { new EditorBuildSettingsScene(scenePath, true) };
            AssetDatabase.SaveAssets();

            return UnityMCPJson.Ok(
                "{\"scenePath\":" + UnityMCPJson.Quote(scenePath) +
                ",\"usedRealDucato\":" + (usedRealDucato ? "true" : "false") +
                ",\"calibratedLights\":" + calibratedLights +
                ",\"ducatoBoundsSize\":" + UnityMCPJson.Quote(vanBounds.size.ToString("F2")) +
                ",\"cameraPos\":" + UnityMCPJson.Quote(camGo.transform.position.ToString("F2")) + "}"
            );
        }

        private static GameObject CreateBox(string name, Transform parent, Vector3 pos, Vector3 scale, Material mat)
        {
            var go = GameObject.CreatePrimitive(PrimitiveType.Cube);
            go.name = name;
            go.transform.SetParent(parent, false);
            go.transform.localPosition = pos;
            go.transform.localScale = scale;
            if (mat != null) go.GetComponent<Renderer>().sharedMaterial = mat;
            return go;
        }

        private static GameObject CreateSphere(string name, Transform parent, Vector3 pos, Vector3 scale, Material mat)
        {
            var go = GameObject.CreatePrimitive(PrimitiveType.Sphere);
            go.name = name;
            go.transform.SetParent(parent, false);
            go.transform.localPosition = pos;
            go.transform.localScale = scale;
            if (mat != null) go.GetComponent<Renderer>().sharedMaterial = mat;
            return go;
        }

        private static Material CreateLitMaterial(string assetPath, Shader shader, Color color, float smoothness)
        {
            var mat = new Material(shader);
            mat.SetColor("_BaseColor", color);
            mat.SetFloat("_Smoothness", smoothness);
            mat.enableInstancing = true;
            SaveMaterial(mat, assetPath);
            return mat;
        }

        private static Material CreateEmissiveMaterial(string assetPath, Shader shader, Color color, float emissionIntensity)
        {
            var mat = new Material(shader);
            mat.SetColor("_BaseColor", color);
            mat.EnableKeyword("_EMISSION");
            mat.SetColor("_EmissionColor", color * emissionIntensity);
            mat.enableInstancing = true;
            SaveMaterial(mat, assetPath);
            return mat;
        }

        private static Material CreateBuildingMaterial(string assetPath, Shader shader, Color facadeColor)
        {
            var mat = new Material(shader);
            mat.SetColor("_BaseColor", facadeColor);
            mat.SetFloat("_NightFactor", 0.58f);
            mat.SetFloat("_EmissiveStrength", 1.85f);
            mat.enableInstancing = true;
            SaveMaterial(mat, assetPath);
            return mat;
        }

        private static void SaveMaterial(Material mat, string assetPath)
        {
            Directory.CreateDirectory(Path.Combine(Application.dataPath, "Materials"));
            var existing = AssetDatabase.LoadAssetAtPath<Material>(assetPath);
            if (existing != null) AssetDatabase.DeleteAsset(assetPath);
            AssetDatabase.CreateAsset(mat, assetPath);
        }
    }
}
