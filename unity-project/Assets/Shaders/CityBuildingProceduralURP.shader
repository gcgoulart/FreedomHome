Shader "FreedomHome/CityBuildingProceduralURP"
{
    Properties
    {
        _BaseColor ("Facade Color", Color) = (0.78, 0.77, 0.74, 1)
        _RoofColor ("Roof Color", Color) = (0.40, 0.42, 0.45, 1)
        _WindowColor ("Window Glass Tint", Color) = (0.14, 0.19, 0.27, 1)
        _EmissiveColor ("Warm Window Glow", Color) = (1.0, 0.74, 0.38, 1)
        _EmissiveStrength ("Night Emissive Intensity", Range(0, 5)) = 1.85
        _NightFactor ("Night Factor (0=Day, 1=Night)", Range(0, 1)) = 0.55
        _WindowScaleX ("Window Columns per Meter", Float) = 0.38
        _WindowScaleY ("Floors per Meter", Float) = 0.29
        _Smoothness ("Facade Smoothness", Range(0, 1)) = 0.22
        _GlassSmoothness ("Glass Smoothness", Range(0, 1)) = 0.85
    }

    SubShader
    {
        Tags
        {
            "RenderType" = "Opaque"
            "RenderPipeline" = "UniversalPipeline"
            "Queue" = "Geometry"
        }

        Pass
        {
            Name "ForwardLit"
            Tags { "LightMode" = "UniversalForward" }

            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE _MAIN_LIGHT_SHADOWS_SCREEN
            #pragma multi_compile _ _SHADOWS_SOFT
            #pragma multi_compile_fog
            #pragma multi_compile_instancing

            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"

            float _FreedomGlobalNightFactor;

            CBUFFER_START(UnityPerMaterial)
                half4 _BaseColor;
                half4 _RoofColor;
                half4 _WindowColor;
                half4 _EmissiveColor;
                half _EmissiveStrength;
                half _NightFactor;
                float _WindowScaleX;
                float _WindowScaleY;
                half _Smoothness;
                half _GlassSmoothness;
            CBUFFER_END

            struct Attributes
            {
                float4 positionOS : POSITION;
                float3 normalOS   : NORMAL;
                UNITY_VERTEX_INPUT_INSTANCE_ID
            };

            struct Varyings
            {
                float4 positionCS : SV_POSITION;
                float3 positionWS : TEXCOORD0;
                float3 positionOS : TEXCOORD3;
                float3 normalWS   : TEXCOORD1;
                half fogFactor    : TEXCOORD2;
                UNITY_VERTEX_INPUT_INSTANCE_ID
            };

            float Hash21(float2 p)
            {
                p = frac(p * float2(123.34, 456.21));
                p += dot(p, p + 45.32);
                return frac(p.x * p.y);
            }

            Varyings vert(Attributes IN)
            {
                Varyings OUT;
                UNITY_SETUP_INSTANCE_ID(IN);
                UNITY_TRANSFER_INSTANCE_ID(IN, OUT);

                VertexPositionInputs posInputs = GetVertexPositionInputs(IN.positionOS.xyz);
                VertexNormalInputs normInputs = GetVertexNormalInputs(IN.normalOS);

                OUT.positionCS = posInputs.positionCS;
                OUT.positionWS = posInputs.positionWS;
                OUT.positionOS = IN.positionOS.xyz;
                OUT.normalWS = normInputs.normalWS;
                OUT.fogFactor = ComputeFogFactor(posInputs.positionCS.z);
                return OUT;
            }

            half4 frag(Varyings IN) : SV_Target
            {
                UNITY_SETUP_INSTANCE_ID(IN);
                float3 normalWS = normalize(IN.normalWS);
                float3 viewDirWS = normalize(GetWorldSpaceViewDir(IN.positionWS));

                // Separate clean roofs from vertical walls (works with OSM Buildings on any slope!)
                half isRoof = smoothstep(0.62, 0.82, abs(normalWS.y));

                // Tri-planar facade UV in meters (zero UV dependency for Cesium OSM Buildings)
                float horizCoord = abs(normalWS.x) > abs(normalWS.z) ? IN.positionWS.z : IN.positionWS.x;
                float2 gridUV = float2(horizCoord * _WindowScaleX, IN.positionWS.y * _WindowScaleY);
                float2 cellId = floor(gridUV);
                float2 cellFrac = frac(gridUV);

                float winX = step(0.18, cellFrac.x) * step(cellFrac.x, 0.82);
                float winY = step(0.24, cellFrac.y) * step(cellFrac.y, 0.84);
                half isWindow = (half)(winX * winY) * (1.0h - isRoof);

                // Subtle per-building color variation based on world block hash
                float bldgHash = Hash21(floor(IN.positionWS.xz * 0.04));
                half3 paletteTint = lerp(half3(0.86, 0.84, 0.80), half3(0.68, 0.72, 0.77), (half)bldgHash);
                half3 facadeTint = _BaseColor.rgb * paletteTint;

                half3 surfaceAlbedo = lerp(facadeTint, _RoofColor.rgb, isRoof);
                surfaceAlbedo = lerp(surfaceAlbedo, _WindowColor.rgb, isWindow);

                half smoothness = lerp(_Smoothness, _GlassSmoothness, isWindow);

                // Combine global solar cycle night factor with material default
                half nightFactor = (_FreedomGlobalNightFactor > 0.001) ? (half)_FreedomGlobalNightFactor : _NightFactor;

                // Deterministic per-window lit variation (warm amber glow at dusk/night, zero extra realtime lights!)
                float rnd = Hash21(cellId + floor(IN.positionWS.xz * 0.05));
                half litChance = step(0.54, rnd) * nightFactor;
                half brightnessVar = (half)(0.65 + 0.55 * Hash21(cellId * 1.73));

                // Crisp sky reflection on glass during daytime
                half fresnel = pow(1.0h - saturate(dot(normalWS, viewDirWS)), 2.8h);
                half3 skySpec = half3(0.52, 0.67, 0.86) * fresnel * isWindow * (1.0h - nightFactor * 0.55h);

                // Directional sun + shadows + ambient SH
                float4 shadowCoord = TransformWorldToShadowCoord(IN.positionWS);
                Light mainLight = GetMainLight(shadowCoord);
                half ndl = saturate(dot(normalWS, mainLight.direction));
                half3 directLit = mainLight.color * (ndl * mainLight.shadowAttenuation);
                half3 ambient = SampleSH(normalWS);

                half3 emissive = _EmissiveColor.rgb * (_EmissiveStrength * litChance * brightnessVar * isWindow);
                half3 color = surfaceAlbedo * (directLit + ambient) + skySpec + emissive;

                half3 halfVec = normalize(mainLight.direction + viewDirWS);
                half spec = pow(saturate(dot(normalWS, halfVec)), lerp(12.0h, 64.0h, isWindow));
                color += mainLight.color * spec * smoothness * 0.35h * mainLight.shadowAttenuation;

                color = MixFog(color, IN.fogFactor);
                return half4(color, 1.0h);
            }
            ENDHLSL
        }

        UsePass "Universal Render Pipeline/Lit/ShadowCaster"
        UsePass "Universal Render Pipeline/Lit/DepthOnly"
    }
}
