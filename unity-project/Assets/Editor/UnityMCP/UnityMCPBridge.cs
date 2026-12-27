using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.IO;
using System.Net;
using System.Text;
using System.Threading;
using FreedomHome.Core;
using Unity.Scripting.LifecycleManagement;
using UnityEditor;
using UnityEngine;

namespace FreedomHome.Editor.UnityMCP
{
    [InitializeOnLoad]
    [NoAutoStaticsCleanup]
    public static class UnityMCPBridge
    {
        public const int Port = 17890;
        private static HttpListener _listener;
        private static Thread _listenerThread;
        private static volatile bool _running;

        private sealed class PendingRequest
        {
            public string Tool;
            public string ParamsJson;
            public string ResponseJson;
            public readonly ManualResetEventSlim Done = new ManualResetEventSlim(false);
        }

        private static readonly ConcurrentQueue<PendingRequest> Queue = new ConcurrentQueue<PendingRequest>();

        [Serializable]
        public sealed class ConsoleEntry
        {
            public string timestamp;
            public string type;
            public string message;
            public string stackTrace;
        }

        private static readonly object LogLock = new object();
        private static readonly List<ConsoleEntry> Logs = new List<ConsoleEntry>(256);
        private const int MaxLogs = 400;

        static UnityMCPBridge()
        {
            Application.logMessageReceivedThreaded -= OnLogReceived;
            Application.logMessageReceivedThreaded += OnLogReceived;

            EditorApplication.update -= ProcessMainThreadQueue;
            EditorApplication.update += ProcessMainThreadQueue;

            EditorPlayModePumpHost.OnUpdateTick = PumpQueue;

            EditorApplication.playModeStateChanged -= OnPlayModeStateChanged;
            EditorApplication.playModeStateChanged += OnPlayModeStateChanged;

            AssemblyReloadEvents.beforeAssemblyReload -= StopServer;
            AssemblyReloadEvents.beforeAssemblyReload += StopServer;

            EditorApplication.quitting -= StopServer;
            EditorApplication.quitting += StopServer;

            // Do not start background listener during one-shot batchmode unless explicitly desired
            if (!Application.isBatchMode)
            {
                StartServer();
            }
        }

        private static void OnPlayModeStateChanged(PlayModeStateChange state)
        {
            EditorApplication.update -= ProcessMainThreadQueue;
            EditorApplication.update += ProcessMainThreadQueue;
            EditorPlayModePumpHost.OnUpdateTick = PumpQueue;
            if (!_running && !Application.isBatchMode)
            {
                StartServer();
            }
        }

        private static void OnLogReceived(string condition, string stackTrace, LogType type)
        {
            lock (LogLock)
            {
                if (Logs.Count >= MaxLogs)
                {
                    Logs.RemoveAt(0);
                }
                Logs.Add(new ConsoleEntry
                {
                    timestamp = DateTime.UtcNow.ToString("O"),
                    type = type.ToString(),
                    message = condition ?? string.Empty,
                    stackTrace = stackTrace ?? string.Empty
                });
            }
        }

        public static List<ConsoleEntry> GetLogs(string filter, int limit)
        {
            lock (LogLock)
            {
                var result = new List<ConsoleEntry>();
                for (int i = Logs.Count - 1; i >= 0 && result.Count < limit; i--)
                {
                    var entry = Logs[i];
                    if (MatchesFilter(entry.type, filter))
                    {
                        result.Add(entry);
                    }
                }
                result.Reverse();
                return result;
            }
        }

        public static void ClearCapturedLogs()
        {
            lock (LogLock)
            {
                Logs.Clear();
            }
        }

        private static bool MatchesFilter(string type, string filter)
        {
            if (string.IsNullOrEmpty(filter) || filter == "all") return true;
            if (filter == "errors") return type == "Error" || type == "Exception" || type == "Assert";
            if (filter == "warnings") return type == "Warning";
            if (filter == "logs") return type == "Log";
            return true;
        }

        [MenuItem("FreedomHome/Unity MCP/Restart Bridge")]
        public static void RestartServer()
        {
            StopServer();
            StartServer();
        }

        [MenuItem("FreedomHome/Unity MCP/Status")]
        public static void LogStatus()
        {
            Debug.Log($"[UnityMCP] Running={_running}, URL=http://127.0.0.1:{Port}/, PlayMode={EditorApplication.isPlaying}");
        }

        public static void StartServer()
        {
            if (_running) return;
            try
            {
                _listener = new HttpListener();
                _listener.Prefixes.Add($"http://127.0.0.1:{Port}/");
                _listener.Start();
                _running = true;

                _listenerThread = new Thread(ListenLoop)
                {
                    IsBackground = true,
                    Name = "FreedomHome-UnityMCP-Listener"
                };
                _listenerThread.Start();
                Debug.Log($"[UnityMCP] Bridge listening on http://127.0.0.1:{Port}/");
            }
            catch (Exception ex)
            {
                _running = false;
                Debug.LogWarning($"[UnityMCP] Could not start bridge on port {Port}: {ex.Message}");
            }
        }

        public static void StopServer()
        {
            _running = false;
            try
            {
                _listener?.Stop();
                _listener?.Close();
            }
            catch
            {
                // Ignore shutdown exceptions
            }
            _listener = null;
        }

        [Serializable]
        private sealed class IncomingEnvelope
        {
            public string tool;
            public string paramsJson;
        }

        private static void ListenLoop()
        {
            while (_running && _listener != null && _listener.IsListening)
            {
                HttpListenerContext ctx = null;
                try
                {
                    ctx = _listener.GetContext();
                }
                catch
                {
                    if (!_running) break;
                    continue;
                }

                ThreadPool.QueueUserWorkItem(_ => HandleHttpContext(ctx));
            }
        }

        private static void HandleHttpContext(HttpListenerContext ctx)
        {
            try
            {
                if (ctx.Request.HttpMethod == "GET" && ctx.Request.Url.AbsolutePath == "/health")
                {
                    WriteJson(ctx.Response, 200, "{\"ok\":true,\"bridge\":\"FreedomHome-UnityMCP\",\"port\":" + Port + "}");
                    return;
                }

                if (ctx.Request.HttpMethod != "POST" || ctx.Request.Url.AbsolutePath != "/execute")
                {
                    WriteJson(ctx.Response, 404, "{\"ok\":false,\"error\":\"Not found\"}");
                    return;
                }

                string body;
                using (var reader = new StreamReader(ctx.Request.InputStream, Encoding.UTF8))
                {
                    body = reader.ReadToEnd();
                }

                var envelope = JsonUtility.FromJson<IncomingEnvelope>(body);
                if (envelope == null || string.IsNullOrEmpty(envelope.tool))
                {
                    WriteJson(ctx.Response, 400, "{\"ok\":false,\"error\":\"Missing tool in request\"}");
                    return;
                }

                var pending = new PendingRequest
                {
                    Tool = envelope.tool,
                    ParamsJson = string.IsNullOrEmpty(envelope.paramsJson) ? "{}" : envelope.paramsJson
                };

                Queue.Enqueue(pending);
                bool completed = pending.Done.Wait(TimeSpan.FromSeconds(120));
                if (!completed)
                {
                    WriteJson(ctx.Response, 504, "{\"ok\":false,\"error\":\"Unity Main Thread execution timed out\"}");
                    return;
                }

                WriteJson(ctx.Response, 200, pending.ResponseJson ?? "{\"ok\":false,\"error\":\"Empty response\"}");
            }
            catch (Exception ex)
            {
                try
                {
                    WriteJson(ctx.Response, 500, "{\"ok\":false,\"error\":" + UnityMCPJson.Quote(ex.Message) + "}");
                }
                catch
                {
                    // Ignore write failures
                }
            }
        }

        private static void WriteJson(HttpListenerResponse response, int statusCode, string json)
        {
            byte[] data = Encoding.UTF8.GetBytes(json);
            response.StatusCode = statusCode;
            response.ContentType = "application/json; charset=utf-8";
            response.ContentLength64 = data.Length;
            response.OutputStream.Write(data, 0, data.Length);
            response.OutputStream.Close();
        }

        private static void ProcessMainThreadQueue()
        {
            PumpQueue();
        }

        public static void PumpQueue()
        {
            int processed = 0;
            while (processed < 8 && Queue.TryDequeue(out var req))
            {
                processed++;
                try
                {
                    req.ResponseJson = UnityMCPHandlers.Execute(req.Tool, req.ParamsJson);
                }
                catch (Exception ex)
                {
                    req.ResponseJson = "{\"ok\":false,\"error\":" + UnityMCPJson.Quote(ex.ToString()) + "}";
                }
                finally
                {
                    req.Done.Set();
                }
            }
        }
    }
}
