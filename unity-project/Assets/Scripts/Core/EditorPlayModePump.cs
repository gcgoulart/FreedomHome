#if UNITY_EDITOR
using System;
using UnityEngine;

namespace FreedomHome.Core
{
    public static class EditorPlayModePumpHost
    {
        public static Action OnUpdateTick;
    }

    public sealed class EditorPlayModePump : MonoBehaviour
    {
        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.BeforeSceneLoad)]
        private static void EnsurePumpExists()
        {
            if (Application.isBatchMode) return;
            var go = new GameObject("__FreedomHome_EditorPlayModePump")
            {
                hideFlags = HideFlags.HideAndDontSave
            };
            DontDestroyOnLoad(go);
            go.AddComponent<EditorPlayModePump>();
        }

        private void Update()
        {
            EditorPlayModePumpHost.OnUpdateTick?.Invoke();
        }
    }
}
#endif
