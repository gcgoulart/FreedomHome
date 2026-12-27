import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const UNITY_BRIDGE_URL = process.env.UNITY_MCP_URL || "http://127.0.0.1:17890";
const DEFAULT_TIMEOUT_MS = 60000;

interface UnityBridgeResponse {
  ok: boolean;
  data?: unknown;
  error?: string;
}

async function callUnity(
  tool: string,
  params: Record<string, unknown>,
  timeoutMs = DEFAULT_TIMEOUT_MS
): Promise<UnityBridgeResponse> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${UNITY_BRIDGE_URL}/execute`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tool, paramsJson: JSON.stringify(params) }),
      signal: controller.signal,
    });
    const text = await res.text();
    try {
      return JSON.parse(text) as UnityBridgeResponse;
    } catch {
      return { ok: false, error: `Invalid JSON from Unity bridge (HTTP ${res.status}): ${text}` };
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      error: `Failed to reach Unity Editor bridge at ${UNITY_BRIDGE_URL}. Is the Unity Editor open with FreedomHome? (${message})`,
    };
  } finally {
    clearTimeout(timer);
  }
}

function formatResult(res: UnityBridgeResponse) {
  if (!res.ok) {
    return {
      isError: true,
      content: [{ type: "text" as const, text: `Unity MCP Error: ${res.error ?? "Unknown error"}` }],
    };
  }
  const text = typeof res.data === "string" ? res.data : JSON.stringify(res.data ?? { ok: true }, null, 2);
  return {
    content: [{ type: "text" as const, text }],
  };
}

const server = new McpServer({
  name: "freedomhome-unity-mcp",
  version: "1.0.0",
});

// 1. unity_hierarchy_and_inspector
server.tool(
  "unity_hierarchy_and_inspector",
  "List scene hierarchy, create/edit/delete GameObjects, update Transforms, attach C# scripts, or set serialized properties.",
  {
    action: z.enum(["list", "create", "update_transform", "delete", "add_component", "set_property", "inspect"]),
    path: z.string().optional().describe("Hierarchy path of target GameObject (e.g. 'World/Ducato' or 'Main Camera')"),
    name: z.string().optional().describe("Name for new GameObject"),
    parentPath: z.string().optional().describe("Optional parent GameObject path"),
    primitiveType: z.enum(["None", "Cube", "Sphere", "Capsule", "Cylinder", "Plane", "Quad"]).optional(),
    position: z.array(z.number()).length(3).optional(),
    rotation: z.array(z.number()).length(3).optional(),
    scale: z.array(z.number()).length(3).optional(),
    active: z.boolean().optional(),
    componentType: z.string().optional().describe("Component type name (e.g. 'UnityEngine.Light' or 'FreedomHome.MyScript')"),
    propertyName: z.string().optional().describe("Serialized property or field name"),
    propertyValue: z.string().optional().describe("Stringified value for serialized property"),
    maxDepth: z.number().int().min(1).max(10).optional(),
  },
  async (args) => formatResult(await callUnity("unity_hierarchy_and_inspector", args))
);

// 2. unity_compile_and_console
server.tool(
  "unity_compile_and_console",
  "Trigger AssetDatabase.Refresh(), read Unity Console logs/warnings/errors, clear console, or toggle Play Mode.",
  {
    action: z.enum(["refresh", "get_console", "clear_console", "set_playmode", "status"]),
    playMode: z.boolean().optional().describe("True to enter Play Mode, false to exit"),
    filter: z.enum(["all", "errors", "warnings", "logs"]).optional(),
    limit: z.number().int().min(1).max(200).optional(),
  },
  async (args) => formatResult(await callUnity("unity_compile_and_console", args, 120000))
);

// 3. unity_capture_screenshot
server.tool(
  "unity_capture_screenshot",
  "Capture a PNG screenshot of the Game View (exact Galaxy S25 Plus 19.5:9 landscape or portrait) or Scene View for visual verification.",
  {
    view: z.enum(["game", "scene"]).default("game"),
    orientation: z.enum(["landscape", "portrait", "custom"]).default("landscape"),
    width: z.number().int().min(320).max(3840).optional(),
    height: z.number().int().min(320).max(3840).optional(),
    cameraPath: z.string().optional().describe("Optional camera GameObject path; defaults to Main Camera"),
    outputPath: z.string().optional().describe("Absolute or project-relative PNG output path"),
  },
  async (args) => formatResult(await callUnity("unity_capture_screenshot", args))
);

// 4. unity_scene_and_prefabs
server.tool(
  "unity_scene_and_prefabs",
  "Create, open, or save Unity scenes, and create or instantiate Prefabs and imported 3D models.",
  {
    action: z.enum(["new_scene", "open_scene", "save_scene", "create_prefab", "instantiate_asset", "setup_sunset_test", "setup_phase1_saopaulo"]),
    scenePath: z.string().optional().describe("Project-relative scene path (e.g. 'Assets/Scenes/SunsetTest.unity')"),
    assetPath: z.string().optional().describe("Project-relative asset/prefab/model path"),
    targetObjectPath: z.string().optional().describe("Scene GameObject path to save as prefab"),
    instanceName: z.string().optional().describe("Name for instantiated object"),
    parentPath: z.string().optional(),
    position: z.array(z.number()).length(3).optional(),
    rotation: z.array(z.number()).length(3).optional(),
    scale: z.array(z.number()).length(3).optional(),
  },
  async (args) => formatResult(await callUnity("unity_scene_and_prefabs", args, 90000))
);

// 5. unity_cesium_teleport
server.tool(
  "unity_cesium_teleport",
  "Move the CesiumGeoreference origin to a specific latitude, longitude, and height for real-world testing.",
  {
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    height: z.number().default(760),
    georeferencePath: z.string().optional(),
  },
  async (args) => formatResult(await callUnity("unity_cesium_teleport", args))
);

// 6. unity_build_android
server.tool(
  "unity_build_android",
  "Validate Android Player Settings (IL2CPP, ARM64, URP, orientation) or build a test Android APK.",
  {
    action: z.enum(["validate", "build_apk"]),
    outputApkPath: z.string().optional().describe("Output path for APK (defaults to Builds/FreedomHome-dev.apk)"),
    developmentBuild: z.boolean().default(true),
  },
  async (args) => formatResult(await callUnity("unity_build_android", args, 600000))
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error("Fatal error in freedomhome-unity-mcp:", err);
  process.exit(1);
});
