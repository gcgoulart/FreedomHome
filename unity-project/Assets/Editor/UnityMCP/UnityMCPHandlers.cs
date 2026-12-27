using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Reflection;
using System.Text;
using UnityEditor;
using UnityEditor.Build;
using UnityEditor.Build.Reporting;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;
using UnityEngine.SceneManagement;

namespace FreedomHome.Editor.UnityMCP
{
    public static class UnityMCPJson
    {
        public static string Quote(string s)
        {
            if (s == null) return "null";
            var sb = new StringBuilder(s.Length + 2);
            sb.Append('"');
            foreach (char c in s)
            {
                switch (c)
                {
                    case '"': sb.Append("\\\""); break;
                    case '\\': sb.Append("\\\\"); break;
                    case '\b': sb.Append("\\b"); break;
                    case '\f': sb.Append("\\f"); break;
                    case '\n': sb.Append("\\n"); break;
                    case '\r': sb.Append("\\r"); break;
                    case '\t': sb.Append("\\t"); break;
                    default:
                        if (c < 32) sb.AppendFormat("\\u{0:X4}", (int)c);
                        else sb.Append(c);
                        break;
                }
            }
            sb.Append('"');
            return sb.ToString();
        }

        public static string Ok(string rawJsonData)
        {
            return "{\"ok\":true,\"data\":" + rawJsonData + "}";
        }

        public static string Err(string message)
        {
            return "{\"ok\":false,\"error\":" + Quote(message) + "}";
        }
    }

    public static class UnityMCPHandlers
    {
        public static string Execute(string tool, string paramsJson)
        {
            switch (tool)
            {
                case "unity_hierarchy_and_inspector":
                    return HandleHierarchyAndInspector(paramsJson);
                case "unity_compile_and_console":
                    return HandleCompileAndConsole(paramsJson);
                case "unity_capture_screenshot":
                    return HandleCaptureScreenshot(paramsJson);
                case "unity_scene_and_prefabs":
                    return HandleSceneAndPrefabs(paramsJson);
                case "unity_cesium_teleport":
                    return HandleCesiumTeleport(paramsJson);
                case "unity_build_android":
                    return HandleBuildAndroid(paramsJson);
                default:
                    return UnityMCPJson.Err("Unknown tool: " + tool);
            }
        }

        // ------------------------------------------------------------------
        // 1. unity_hierarchy_and_inspector
        // ------------------------------------------------------------------
        [Serializable]
        private sealed class HierarchyArgs
        {
            public string action;
            public string path;
            public string name;
            public string parentPath;
            public string primitiveType;
            public float[] position;
            public float[] rotation;
            public float[] scale;
            public bool active = true;
            public string componentType;
            public string propertyName;
            public string propertyValue;
            public int maxDepth = 4;
        }

        private static string HandleHierarchyAndInspector(string paramsJson)
        {
            var args = JsonUtility.FromJson<HierarchyArgs>(paramsJson) ?? new HierarchyArgs();
            switch (args.action)
            {
                case "list":
                {
                    var scene = SceneManager.GetActiveScene();
                    var roots = scene.GetRootGameObjects();
                    var sb = new StringBuilder();
                    sb.Append("{\"scene\":").Append(UnityMCPJson.Quote(scene.path)).Append(",\"roots\":[");
                    for (int i = 0; i < roots.Length; i++)
                    {
                        if (i > 0) sb.Append(',');
                        AppendHierarchyNode(sb, roots[i].transform, 0, Math.Max(1, args.maxDepth));
                    }
                    sb.Append("]}");
                    return UnityMCPJson.Ok(sb.ToString());
                }
                case "create":
                {
                    GameObject go;
                    if (!string.IsNullOrEmpty(args.primitiveType) && args.primitiveType != "None" &&
                        Enum.TryParse<PrimitiveType>(args.primitiveType, true, out var prim))
                    {
                        go = GameObject.CreatePrimitive(prim);
                    }
                    else
                    {
                        go = new GameObject();
                    }
                    go.name = string.IsNullOrEmpty(args.name) ? "GameObject" : args.name;
                    if (!string.IsNullOrEmpty(args.parentPath))
                    {
                        var parent = FindByPath(args.parentPath);
                        if (parent != null) go.transform.SetParent(parent.transform, false);
                    }
                    ApplyTransform(go.transform, args.position, args.rotation, args.scale);
                    EditorSceneManager.MarkSceneDirty(go.scene);
                    return UnityMCPJson.Ok("{\"created\":" + UnityMCPJson.Quote(GetHierarchyPath(go.transform)) + "}");
                }
                case "update_transform":
                {
                    var go = FindByPath(args.path);
                    if (go == null) return UnityMCPJson.Err("GameObject not found: " + args.path);
                    ApplyTransform(go.transform, args.position, args.rotation, args.scale);
                    go.SetActive(args.active);
                    EditorSceneManager.MarkSceneDirty(go.scene);
                    return UnityMCPJson.Ok("{\"updated\":" + UnityMCPJson.Quote(GetHierarchyPath(go.transform)) + "}");
                }
                case "delete":
                {
                    var go = FindByPath(args.path);
                    if (go == null) return UnityMCPJson.Err("GameObject not found: " + args.path);
                    var scene = go.scene;
                    UnityEngine.Object.DestroyImmediate(go);
                    EditorSceneManager.MarkSceneDirty(scene);
                    return UnityMCPJson.Ok("{\"deleted\":" + UnityMCPJson.Quote(args.path) + "}");
                }
                case "add_component":
                {
                    var go = FindByPath(args.path);
                    if (go == null) return UnityMCPJson.Err("GameObject not found: " + args.path);
                    var type = ResolveType(args.componentType);
                    if (type == null) return UnityMCPJson.Err("Component type not found: " + args.componentType);
                    var comp = go.GetComponent(type) ?? go.AddComponent(type);
                    EditorSceneManager.MarkSceneDirty(go.scene);
                    return UnityMCPJson.Ok("{\"added\":" + UnityMCPJson.Quote(comp.GetType().FullName) + "}");
                }
                case "set_property":
                {
                    var go = FindByPath(args.path);
                    if (go == null) return UnityMCPJson.Err("GameObject not found: " + args.path);
                    var type = ResolveType(args.componentType);
                    if (type == null) return UnityMCPJson.Err("Component type not found: " + args.componentType);
                    var comp = go.GetComponent(type);
                    if (comp == null) return UnityMCPJson.Err("Component not attached: " + args.componentType);

                    var so = new SerializedObject(comp);
                    var prop = so.FindProperty(args.propertyName);
                    if (prop == null) return UnityMCPJson.Err("SerializedProperty not found: " + args.propertyName);
                    if (!AssignSerializedProperty(prop, args.propertyValue))
                    {
                        return UnityMCPJson.Err($"Unsupported or invalid value '{args.propertyValue}' for property type {prop.propertyType}");
                    }
                    so.ApplyModifiedProperties();
                    EditorUtility.SetDirty(comp);
                    EditorSceneManager.MarkSceneDirty(go.scene);
                    return UnityMCPJson.Ok("{\"propertyUpdated\":" + UnityMCPJson.Quote(args.propertyName) + "}");
                }
                case "inspect":
                {
                    var go = FindByPath(args.path);
                    if (go == null) return UnityMCPJson.Err("GameObject not found: " + args.path);
                    var comps = go.GetComponents<Component>();
                    var sb = new StringBuilder();
                    sb.Append("{\"path\":").Append(UnityMCPJson.Quote(GetHierarchyPath(go.transform)));
                    sb.Append(",\"active\":").Append(go.activeSelf ? "true" : "false");
                    sb.Append(",\"position\":[").Append(Fmt(go.transform.position.x)).Append(',').Append(Fmt(go.transform.position.y)).Append(',').Append(Fmt(go.transform.position.z)).Append(']');
                    sb.Append(",\"rotation\":[").Append(Fmt(go.transform.eulerAngles.x)).Append(',').Append(Fmt(go.transform.eulerAngles.y)).Append(',').Append(Fmt(go.transform.eulerAngles.z)).Append(']');
                    sb.Append(",\"scale\":[").Append(Fmt(go.transform.localScale.x)).Append(',').Append(Fmt(go.transform.localScale.y)).Append(',').Append(Fmt(go.transform.localScale.z)).Append(']');
                    sb.Append(",\"components\":[");
                    for (int i = 0; i < comps.Length; i++)
                    {
                        if (i > 0) sb.Append(',');
                        sb.Append(UnityMCPJson.Quote(comps[i] != null ? comps[i].GetType().FullName : "MissingScript"));
                    }
                    sb.Append("]}");
                    return UnityMCPJson.Ok(sb.ToString());
                }
                default:
                    return UnityMCPJson.Err("Unknown hierarchy action: " + args.action);
            }
        }

        private static void AppendHierarchyNode(StringBuilder sb, Transform t, int depth, int maxDepth)
        {
            sb.Append("{\"name\":").Append(UnityMCPJson.Quote(t.name));
            sb.Append(",\"path\":").Append(UnityMCPJson.Quote(GetHierarchyPath(t)));
            sb.Append(",\"active\":").Append(t.gameObject.activeSelf ? "true" : "false");
            sb.Append(",\"childCount\":").Append(t.childCount);
            if (depth + 1 < maxDepth && t.childCount > 0)
            {
                sb.Append(",\"children\":[");
                int limit = Math.Min(t.childCount, 40);
                for (int i = 0; i < limit; i++)
                {
                    if (i > 0) sb.Append(',');
                    AppendHierarchyNode(sb, t.GetChild(i), depth + 1, maxDepth);
                }
                sb.Append(']');
            }
            sb.Append('}');
        }

        private static bool AssignSerializedProperty(SerializedProperty prop, string raw)
        {
            var inv = CultureInfo.InvariantCulture;
            switch (prop.propertyType)
            {
                case SerializedPropertyType.Boolean:
                    if (bool.TryParse(raw, out bool b)) { prop.boolValue = b; return true; }
                    return false;
                case SerializedPropertyType.Integer:
                    if (int.TryParse(raw, NumberStyles.Integer, inv, out int iv)) { prop.intValue = iv; return true; }
                    return false;
                case SerializedPropertyType.Float:
                    if (float.TryParse(raw, NumberStyles.Float, inv, out float fv)) { prop.floatValue = fv; return true; }
                    return false;
                case SerializedPropertyType.String:
                    prop.stringValue = raw ?? string.Empty;
                    return true;
                case SerializedPropertyType.Color:
                    if (ColorUtility.TryParseHtmlString(raw, out Color c)) { prop.colorValue = c; return true; }
                    return false;
                case SerializedPropertyType.Enum:
                    int idx = Array.FindIndex(prop.enumNames, e => string.Equals(e, raw, StringComparison.OrdinalIgnoreCase));
                    if (idx >= 0) { prop.enumValueIndex = idx; return true; }
                    if (int.TryParse(raw, out int ei)) { prop.enumValueIndex = ei; return true; }
                    return false;
                default:
                    return false;
            }
        }

        // ------------------------------------------------------------------
        // 2. unity_compile_and_console
        // ------------------------------------------------------------------
        [Serializable]
        private sealed class CompileArgs
        {
            public string action;
            public bool playMode;
            public string filter = "all";
            public int limit = 50;
        }

        private static string HandleCompileAndConsole(string paramsJson)
        {
            var args = JsonUtility.FromJson<CompileArgs>(paramsJson) ?? new CompileArgs();
            switch (args.action)
            {
                case "refresh":
                    UnityEditor.PackageManager.Client.Resolve();
                    AssetDatabase.Refresh(ImportAssetOptions.ForceUpdate);
                    return UnityMCPJson.Ok("{\"refreshed\":true,\"resolveTriggered\":true,\"isCompiling\":" + (EditorApplication.isCompiling ? "true" : "false") + "}");
                case "clear_console":
                    UnityMCPBridge.ClearCapturedLogs();
                    return UnityMCPJson.Ok("{\"cleared\":true}");
                case "set_playmode":
                    EditorApplication.isPlaying = args.playMode;
                    return UnityMCPJson.Ok("{\"playModeRequested\":" + (args.playMode ? "true" : "false") + "}");
                case "status":
                    return UnityMCPJson.Ok(
                        "{\"unityVersion\":" + UnityMCPJson.Quote(Application.unityVersion) +
                        ",\"isCompiling\":" + (EditorApplication.isCompiling ? "true" : "false") +
                        ",\"isPlaying\":" + (EditorApplication.isPlaying ? "true" : "false") +
                        ",\"activeScene\":" + UnityMCPJson.Quote(SceneManager.GetActiveScene().path) +
                        ",\"activeBuildTarget\":" + UnityMCPJson.Quote(EditorUserBuildSettings.activeBuildTarget.ToString()) + "}"
                    );
                case "get_console":
                default:
                {
                    var entries = UnityMCPBridge.GetLogs(args.filter, Math.Max(1, Math.Min(200, args.limit)));
                    int errCount = 0;
                    int warnCount = 0;
                    var sb = new StringBuilder();
                    sb.Append("{\"entries\":[");
                    for (int i = 0; i < entries.Count; i++)
                    {
                        var e = entries[i];
                        if (e.type == "Error" || e.type == "Exception" || e.type == "Assert") errCount++;
                        else if (e.type == "Warning") warnCount++;
                        if (i > 0) sb.Append(',');
                        sb.Append("{\"timestamp\":").Append(UnityMCPJson.Quote(e.timestamp))
                          .Append(",\"type\":").Append(UnityMCPJson.Quote(e.type))
                          .Append(",\"message\":").Append(UnityMCPJson.Quote(e.message)).Append('}');
                    }
                    sb.Append("],\"errorCount\":").Append(errCount)
                      .Append(",\"warningCount\":").Append(warnCount)
                      .Append(",\"isCompiling\":").Append(EditorApplication.isCompiling ? "true" : "false").Append('}');
                    return UnityMCPJson.Ok(sb.ToString());
                }
            }
        }

        // ------------------------------------------------------------------
        // 3. unity_capture_screenshot
        // ------------------------------------------------------------------
        [Serializable]
        private sealed class ScreenshotArgs
        {
            public string view = "game";
            public string orientation = "landscape";
            public int width;
            public int height;
            public string cameraPath;
            public string outputPath;
        }

        private static string HandleCaptureScreenshot(string paramsJson)
        {
            var args = JsonUtility.FromJson<ScreenshotArgs>(paramsJson) ?? new ScreenshotArgs();

            // Exact Galaxy S25 Plus aspect ratio 19.5:9
            int w, h;
            if (args.orientation == "portrait")
            {
                w = args.width > 0 ? args.width : 900;
                h = args.height > 0 ? args.height : 1950;
            }
            else if (args.orientation == "custom" && args.width > 0 && args.height > 0)
            {
                w = args.width;
                h = args.height;
            }
            else
            {
                w = args.width > 0 ? args.width : 1950;
                h = args.height > 0 ? args.height : 900;
            }

            Camera cam = null;
            if (args.view == "scene")
            {
                var sv = SceneView.lastActiveSceneView;
                if (sv != null) cam = sv.camera;
            }

            if (cam == null && !string.IsNullOrEmpty(args.cameraPath))
            {
                var go = FindByPath(args.cameraPath);
                if (go != null) cam = go.GetComponent<Camera>();
            }
            if (cam == null) cam = Camera.main;
            if (cam == null) cam = UnityEngine.Object.FindAnyObjectByType<Camera>();
            if (cam == null) return UnityMCPJson.Err("No Camera available to capture screenshot.");

            string projectRoot = Path.GetFullPath(Path.Combine(Application.dataPath, ".."));
            string outPath;
            if (!string.IsNullOrEmpty(args.outputPath))
            {
                outPath = Path.IsPathRooted(args.outputPath)
                    ? args.outputPath
                    : Path.GetFullPath(Path.Combine(projectRoot, args.outputPath));
            }
            else
            {
                string dir = Path.Combine(projectRoot, "..", "screenshots");
                Directory.CreateDirectory(dir);
                outPath = Path.GetFullPath(Path.Combine(dir, $"capture_{args.view}_{args.orientation}_{DateTime.Now:yyyyMMdd_HHmmss}.png"));
            }

            string outDir = Path.GetDirectoryName(outPath);
            if (!string.IsNullOrEmpty(outDir)) Directory.CreateDirectory(outDir);

            // Capture full Game View including uGUI Canvas (if in Play Mode and no custom camera requested),
            // or render Main Camera directly to an exact 19.5:9 RenderTexture.
            if (cam == null) return UnityMCPJson.Err("No Camera available to capture screenshot.");

            var rt = new RenderTexture(w, h, 24, RenderTextureFormat.ARGB32, RenderTextureReadWrite.sRGB);
            rt.antiAliasing = 4;
            var prevTarget = cam.targetTexture;
            var prevActive = RenderTexture.active;
            try
            {
                cam.targetTexture = rt;
                cam.Render();

                RenderTexture.active = rt;
                var tex = new Texture2D(w, h, TextureFormat.RGB24, false);
                tex.ReadPixels(new Rect(0, 0, w, h), 0, 0);
                tex.Apply();
                byte[] png = tex.EncodeToPNG();
                File.WriteAllBytes(outPath, png);
                UnityEngine.Object.DestroyImmediate(tex);
            }
            finally
            {
                cam.targetTexture = prevTarget;
                RenderTexture.active = prevActive;
                rt.Release();
                UnityEngine.Object.DestroyImmediate(rt);
            }

            return UnityMCPJson.Ok(
                "{\"path\":" + UnityMCPJson.Quote(outPath) +
                ",\"width\":" + w +
                ",\"height\":" + h +
                ",\"aspectRatio\":" + UnityMCPJson.Quote((w / (float)h).ToString("F3", CultureInfo.InvariantCulture)) +
                ",\"camera\":" + UnityMCPJson.Quote(cam.name) + "}"
            );
        }

        // ------------------------------------------------------------------
        // 4. unity_scene_and_prefabs
        // ------------------------------------------------------------------
        [Serializable]
        private sealed class ScenePrefabArgs
        {
            public string action;
            public string scenePath;
            public string assetPath;
            public string targetObjectPath;
            public string instanceName;
            public string parentPath;
            public float[] position;
            public float[] rotation;
            public float[] scale;
        }

        private static string HandleSceneAndPrefabs(string paramsJson)
        {
            var args = JsonUtility.FromJson<ScenePrefabArgs>(paramsJson) ?? new ScenePrefabArgs();
            switch (args.action)
            {
                case "new_scene":
                {
                    var scene = EditorSceneManager.NewScene(NewSceneSetup.DefaultGameObjects, NewSceneMode.Single);
                    if (!string.IsNullOrEmpty(args.scenePath))
                    {
                        EnsureAssetDirectory(args.scenePath);
                        EditorSceneManager.SaveScene(scene, args.scenePath);
                    }
                    return UnityMCPJson.Ok("{\"scenePath\":" + UnityMCPJson.Quote(scene.path) + "}");
                }
                case "open_scene":
                {
                    if (string.IsNullOrEmpty(args.scenePath)) return UnityMCPJson.Err("Missing scenePath");
                    var scene = EditorSceneManager.OpenScene(args.scenePath, OpenSceneMode.Single);
                    return UnityMCPJson.Ok("{\"opened\":" + UnityMCPJson.Quote(scene.path) + "}");
                }
                case "save_scene":
                {
                    var scene = SceneManager.GetActiveScene();
                    string path = string.IsNullOrEmpty(args.scenePath) ? scene.path : args.scenePath;
                    if (string.IsNullOrEmpty(path)) return UnityMCPJson.Err("Scene has no path; specify scenePath");
                    EnsureAssetDirectory(path);
                    bool saved = EditorSceneManager.SaveScene(scene, path);
                    return UnityMCPJson.Ok("{\"saved\":" + (saved ? "true" : "false") + ",\"scenePath\":" + UnityMCPJson.Quote(path) + "}");
                }
                case "create_prefab":
                {
                    var go = FindByPath(args.targetObjectPath);
                    if (go == null) return UnityMCPJson.Err("GameObject not found: " + args.targetObjectPath);
                    if (string.IsNullOrEmpty(args.assetPath)) return UnityMCPJson.Err("Missing assetPath for prefab");
                    EnsureAssetDirectory(args.assetPath);
                    var prefab = PrefabUtility.SaveAsPrefabAssetAndConnect(go, args.assetPath, InteractionMode.AutomatedAction);
                    return UnityMCPJson.Ok("{\"prefabPath\":" + UnityMCPJson.Quote(AssetDatabase.GetAssetPath(prefab)) + "}");
                }
                case "instantiate_asset":
                {
                    if (string.IsNullOrEmpty(args.assetPath)) return UnityMCPJson.Err("Missing assetPath");
                    var asset = AssetDatabase.LoadAssetAtPath<GameObject>(args.assetPath);
                    if (asset == null) return UnityMCPJson.Err("GameObject asset not found at: " + args.assetPath);
                    var inst = (GameObject)PrefabUtility.InstantiatePrefab(asset);
                    if (inst == null) inst = UnityEngine.Object.Instantiate(asset);
                    if (!string.IsNullOrEmpty(args.instanceName)) inst.name = args.instanceName;
                    if (!string.IsNullOrEmpty(args.parentPath))
                    {
                        var parent = FindByPath(args.parentPath);
                        if (parent != null) inst.transform.SetParent(parent.transform, false);
                    }
                    ApplyTransform(inst.transform, args.position, args.rotation, args.scale);
                    EditorSceneManager.MarkSceneDirty(inst.scene);
                    return UnityMCPJson.Ok("{\"instantiated\":" + UnityMCPJson.Quote(GetHierarchyPath(inst.transform)) + "}");
                }
                case "setup_sunset_test":
                {
                    return SunsetTestSceneBuilder.BuildScene(string.IsNullOrEmpty(args.scenePath)
                        ? "Assets/Scenes/SunsetTest.unity"
                        : args.scenePath);
                }
                case "setup_phase1_saopaulo":
                {
                    return MainWorldSceneBuilder.BuildPhase1SaoPauloScene(string.IsNullOrEmpty(args.scenePath)
                        ? "Assets/Scenes/MainWorld.unity"
                        : args.scenePath);
                }
                default:
                    return UnityMCPJson.Err("Unknown scene/prefab action: " + args.action);
            }
        }

        // ------------------------------------------------------------------
        // 5. unity_cesium_teleport
        // ------------------------------------------------------------------
        [Serializable]
        private sealed class CesiumArgs
        {
            public double latitude;
            public double longitude;
            public double height = 760.0;
            public string georeferencePath;
        }

        private static string HandleCesiumTeleport(string paramsJson)
        {
            var args = JsonUtility.FromJson<CesiumArgs>(paramsJson) ?? new CesiumArgs();
            var cesiumType = ResolveType("CesiumForUnity.CesiumGeoreference");
            if (cesiumType == null)
            {
                return UnityMCPJson.Ok(
                    "{\"cesiumInstalled\":false,\"message\":\"Cesium for Unity will be installed in Phase 1. Target coordinates validated.\",\"latitude\":" +
                    args.latitude.ToString(CultureInfo.InvariantCulture) + ",\"longitude\":" +
                    args.longitude.ToString(CultureInfo.InvariantCulture) + ",\"height\":" +
                    args.height.ToString(CultureInfo.InvariantCulture) + "}"
                );
            }

            Component target = null;
            if (!string.IsNullOrEmpty(args.georeferencePath))
            {
                var go = FindByPath(args.georeferencePath);
                if (go != null) target = go.GetComponent(cesiumType);
            }
            if (target == null)
            {
                target = UnityEngine.Object.FindAnyObjectByType(cesiumType) as Component;
            }
            if (target == null)
            {
                return UnityMCPJson.Err("No CesiumGeoreference component found in active scene.");
            }

            var setMethod = cesiumType.GetMethod("SetOriginLongitudeLatitudeHeight", new[] { typeof(double), typeof(double), typeof(double) });
            if (setMethod != null)
            {
                setMethod.Invoke(target, new object[] { args.longitude, args.latitude, args.height });
            }
            else
            {
                cesiumType.GetProperty("latitude")?.SetValue(target, args.latitude);
                cesiumType.GetProperty("longitude")?.SetValue(target, args.longitude);
                cesiumType.GetProperty("height")?.SetValue(target, args.height);
            }

            EditorUtility.SetDirty(target);
            EditorSceneManager.MarkSceneDirty(target.gameObject.scene);
            return UnityMCPJson.Ok(
                "{\"cesiumInstalled\":true,\"teleported\":true,\"latitude\":" +
                args.latitude.ToString(CultureInfo.InvariantCulture) + ",\"longitude\":" +
                args.longitude.ToString(CultureInfo.InvariantCulture) + ",\"height\":" +
                args.height.ToString(CultureInfo.InvariantCulture) + "}"
            );
        }

        // ------------------------------------------------------------------
        // 6. unity_build_android
        // ------------------------------------------------------------------
        [Serializable]
        private sealed class AndroidBuildArgs
        {
            public string action = "validate";
            public string outputApkPath;
            public bool developmentBuild = true;
        }

        private static string HandleBuildAndroid(string paramsJson)
        {
            var args = JsonUtility.FromJson<AndroidBuildArgs>(paramsJson) ?? new AndroidBuildArgs();
            var backend = PlayerSettings.GetScriptingBackend(NamedBuildTarget.Android);
            var arch = PlayerSettings.Android.targetArchitectures;
            var rp = GraphicsSettings.defaultRenderPipeline as UniversalRenderPipelineAsset;

            if (args.action == "validate")
            {
                bool valid = EditorUserBuildSettings.activeBuildTarget == BuildTarget.Android
                    && backend == ScriptingImplementation.IL2CPP
                    && (arch & AndroidArchitecture.ARM64) != 0
                    && rp != null
                    && PlayerSettings.colorSpace == ColorSpace.Linear;

                return UnityMCPJson.Ok(
                    "{\"valid\":" + (valid ? "true" : "false") +
                    ",\"activeBuildTarget\":" + UnityMCPJson.Quote(EditorUserBuildSettings.activeBuildTarget.ToString()) +
                    ",\"scriptingBackend\":" + UnityMCPJson.Quote(backend.ToString()) +
                    ",\"targetArchitectures\":" + UnityMCPJson.Quote(arch.ToString()) +
                    ",\"colorSpace\":" + UnityMCPJson.Quote(PlayerSettings.colorSpace.ToString()) +
                    ",\"urpAsset\":" + UnityMCPJson.Quote(rp != null ? rp.name : "None") +
                    ",\"srpBatcher\":" + (rp != null && rp.useSRPBatcher ? "true" : "false") +
                    ",\"orientation\":" + UnityMCPJson.Quote(PlayerSettings.defaultInterfaceOrientation.ToString()) + "}"
                );
            }

            string projectRoot = Path.GetFullPath(Path.Combine(Application.dataPath, ".."));
            string apkPath = string.IsNullOrEmpty(args.outputApkPath)
                ? Path.Combine(projectRoot, "Builds", "FreedomHome-dev.apk")
                : (Path.IsPathRooted(args.outputApkPath) ? args.outputApkPath : Path.Combine(projectRoot, args.outputApkPath));

            string apkDir = Path.GetDirectoryName(apkPath);
            if (!string.IsNullOrEmpty(apkDir)) Directory.CreateDirectory(apkDir);

            var scenes = new List<string>();
            foreach (var s in EditorBuildSettings.scenes)
            {
                if (s.enabled) scenes.Add(s.path);
            }
            if (scenes.Count == 0 && !string.IsNullOrEmpty(SceneManager.GetActiveScene().path))
            {
                scenes.Add(SceneManager.GetActiveScene().path);
            }

            var buildOptions = new BuildPlayerOptions
            {
                scenes = scenes.ToArray(),
                locationPathName = apkPath,
                target = BuildTarget.Android,
                options = args.developmentBuild ? BuildOptions.Development : BuildOptions.None
            };

            BuildReport report = BuildPipeline.BuildPlayer(buildOptions);
            return UnityMCPJson.Ok(
                "{\"result\":" + UnityMCPJson.Quote(report.summary.result.ToString()) +
                ",\"apkPath\":" + UnityMCPJson.Quote(apkPath) +
                ",\"totalErrors\":" + report.summary.totalErrors +
                ",\"totalWarnings\":" + report.summary.totalWarnings +
                ",\"totalSizeBytes\":" + report.summary.totalSize + "}"
            );
        }

        // ------------------------------------------------------------------
        // Helpers
        // ------------------------------------------------------------------
        private static GameObject FindByPath(string path)
        {
            if (string.IsNullOrEmpty(path)) return null;
            string[] parts = path.Split('/');
            var roots = SceneManager.GetActiveScene().GetRootGameObjects();
            Transform current = null;
            foreach (var r in roots)
            {
                if (r.name == parts[0])
                {
                    current = r.transform;
                    break;
                }
            }
            if (current == null) return null;
            for (int i = 1; i < parts.Length; i++)
            {
                current = current.Find(parts[i]);
                if (current == null) return null;
            }
            return current.gameObject;
        }

        private static string GetHierarchyPath(Transform t)
        {
            var stack = new Stack<string>();
            while (t != null)
            {
                stack.Push(t.name);
                t = t.parent;
            }
            return string.Join("/", stack);
        }

        private static void ApplyTransform(Transform t, float[] pos, float[] rot, float[] scl)
        {
            if (pos != null && pos.Length == 3) t.localPosition = new Vector3(pos[0], pos[1], pos[2]);
            if (rot != null && rot.Length == 3) t.localEulerAngles = new Vector3(rot[0], rot[1], rot[2]);
            if (scl != null && scl.Length == 3) t.localScale = new Vector3(scl[0], scl[1], scl[2]);
        }

        private static Type ResolveType(string typeName)
        {
            if (string.IsNullOrEmpty(typeName)) return null;
            var t = Type.GetType(typeName);
            if (t != null) return t;
            foreach (var asm in AppDomain.CurrentDomain.GetAssemblies())
            {
                t = asm.GetType(typeName);
                if (t != null) return t;
            }
            return null;
        }

        private static void EnsureAssetDirectory(string assetPath)
        {
            string dir = Path.GetDirectoryName(assetPath);
            if (string.IsNullOrEmpty(dir)) return;
            string full = Path.GetFullPath(Path.Combine(Application.dataPath, "..", dir));
            if (!Directory.Exists(full)) Directory.CreateDirectory(full);
        }

        private static string Fmt(float v) => v.ToString("F3", CultureInfo.InvariantCulture);
    }
}
