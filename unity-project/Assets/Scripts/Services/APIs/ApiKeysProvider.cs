using System;
using System.IO;
using UnityEngine;
using UnityEngine.Networking;

namespace FreedomHome.Services.APIs
{
    [Serializable]
    public sealed class ApiKeysConfig
    {
        public string cesiumIonAccessToken = "";
        public string googleMapsTileApiKey = "";
        public string googlePlacesApiKey = "";
        public string openRouteServiceApiKey = "";
        public string googleDriveOAuthClientId = "";
    }

    public static class ApiKeysProvider
    {
        private static ApiKeysConfig _cached;

        public static ApiKeysConfig LoadSync()
        {
            if (_cached != null) return _cached;

            string[] candidatePaths =
            {
                Path.Combine(Application.streamingAssetsPath, "api-keys.local.json"),
                Path.GetFullPath(Path.Combine(Application.dataPath, "..", "..", "api-keys.local.json"))
            };

            foreach (string path in candidatePaths)
            {
                try
                {
                    if (!path.Contains("://") && File.Exists(path))
                    {
                        string json = File.ReadAllText(path);
                        _cached = JsonUtility.FromJson<ApiKeysConfig>(json) ?? new ApiKeysConfig();
                        return _cached;
                    }
                }
                catch (Exception ex)
                {
                    Debug.LogWarning($"[ApiKeysProvider] Failed reading {path}: {ex.Message}");
                }
            }

            // Android StreamingAssets fallback via synchronous UnityWebRequest
            string androidPath = Path.Combine(Application.streamingAssetsPath, "api-keys.local.json");
            if (androidPath.Contains("://"))
            {
                using (var req = UnityWebRequest.Get(androidPath))
                {
                    var op = req.SendWebRequest();
                    while (!op.isDone) { }
                    if (req.result == UnityWebRequest.Result.Success)
                    {
                        _cached = JsonUtility.FromJson<ApiKeysConfig>(req.downloadHandler.text) ?? new ApiKeysConfig();
                        return _cached;
                    }
                }
            }

            _cached = new ApiKeysConfig();
            return _cached;
        }
    }
}
