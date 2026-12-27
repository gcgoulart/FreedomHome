using UnityEditor;
using UnityEditor.Build;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;

namespace FreedomHome.Editor
{
    public static class BootstrapProjectSettings
    {
        [MenuItem("FreedomHome/Bootstrap Project Settings")]
        public static void ConfigureProject()
        {
            Debug.Log("[FreedomHome] Starting Phase -1 project bootstrap...");

            // 1. Identity & orientation (Portrait + Landscape responsive)
            PlayerSettings.companyName = "FreedomHome";
            PlayerSettings.productName = "FreedomHome";
            PlayerSettings.SetApplicationIdentifier(NamedBuildTarget.Android, "com.freedomhome.app");
            PlayerSettings.defaultInterfaceOrientation = UIOrientation.AutoRotation;
            PlayerSettings.allowedAutorotateToPortrait = true;
            PlayerSettings.allowedAutorotateToPortraitUpsideDown = true;
            PlayerSettings.allowedAutorotateToLandscapeLeft = true;
            PlayerSettings.allowedAutorotateToLandscapeRight = true;
            PlayerSettings.colorSpace = ColorSpace.Linear;
            PlayerSettings.runInBackground = true;

            // 2. Android IL2CPP + ARM64 (Samsung Galaxy S25 Plus target)
            PlayerSettings.SetScriptingBackend(NamedBuildTarget.Android, ScriptingImplementation.IL2CPP);
            PlayerSettings.Android.targetArchitectures = AndroidArchitecture.ARM64;
            PlayerSettings.Android.minSdkVersion = AndroidSdkVersions.AndroidApiLevel29;
            PlayerSettings.Android.targetSdkVersion = AndroidSdkVersions.AndroidApiLevelAuto;

            // 3. Switch active build target to Android
            if (EditorUserBuildSettings.activeBuildTarget != BuildTarget.Android)
            {
                bool switched = EditorUserBuildSettings.SwitchActiveBuildTarget(
                    BuildTargetGroup.Android,
                    BuildTarget.Android
                );
                Debug.Log($"[FreedomHome] SwitchActiveBuildTarget(Android): {switched}");
            }

            // 4. Ensure URP Mobile asset is active in GraphicsSettings and QualitySettings with SRP Batcher + HDR
            var mobileRp = AssetDatabase.LoadAssetAtPath<UniversalRenderPipelineAsset>("Assets/Settings/Mobile_RPAsset.asset");
            if (mobileRp == null)
            {
                string[] guids = AssetDatabase.FindAssets("t:UniversalRenderPipelineAsset");
                if (guids.Length > 0)
                {
                    mobileRp = AssetDatabase.LoadAssetAtPath<UniversalRenderPipelineAsset>(AssetDatabase.GUIDToAssetPath(guids[0]));
                }
            }

            if (mobileRp != null)
            {
                mobileRp.useSRPBatcher = true;
                mobileRp.supportsHDR = true;
                EditorUtility.SetDirty(mobileRp);

                GraphicsSettings.defaultRenderPipeline = mobileRp;
                int originalQuality = QualitySettings.GetQualityLevel();
                for (int i = 0; i < QualitySettings.names.Length; i++)
                {
                    QualitySettings.SetQualityLevel(i, false);
                    if (QualitySettings.renderPipeline == null)
                    {
                        QualitySettings.renderPipeline = mobileRp;
                    }
                    else if (QualitySettings.renderPipeline is UniversalRenderPipelineAsset urp)
                    {
                        urp.useSRPBatcher = true;
                        urp.supportsHDR = true;
                        EditorUtility.SetDirty(urp);
                    }
                }
                QualitySettings.SetQualityLevel(originalQuality, false);
                Debug.Log($"[FreedomHome] Active URP asset verified: {mobileRp.name} (SRPBatcher={mobileRp.useSRPBatcher}, HDR={mobileRp.supportsHDR})");
            }
            else
            {
                Debug.LogError("[FreedomHome] No UniversalRenderPipelineAsset found!");
            }

            AssetDatabase.SaveAssets();
            Debug.Log($"[FreedomHome] Bootstrap complete. ActiveTarget={EditorUserBuildSettings.activeBuildTarget}, Backend={PlayerSettings.GetScriptingBackend(NamedBuildTarget.Android)}, Arch={PlayerSettings.Android.targetArchitectures}, ColorSpace={PlayerSettings.colorSpace}");
        }
    }
}
