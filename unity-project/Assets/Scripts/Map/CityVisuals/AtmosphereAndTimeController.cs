using System;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;

namespace FreedomHome.Map.CityVisuals
{
    public enum TimePresetMode
    {
        GoldenHour,
        RealTime,
        Daylight,
        Night
    }

    public sealed class AtmosphereAndTimeController : MonoBehaviour
    {
        public Light sunLight;
        public Volume globalVolume;
        public Material proceduralSkybox;

        [Header("Mode")]
        public TimePresetMode mode = TimePresetMode.GoldenHour;
        public bool tiltShiftEnabled = false;

        private DepthOfField _depthOfField;
        private static readonly int NightFactorShaderId = Shader.PropertyToID("_FreedomGlobalNightFactor");

        public string CurrentModeLabel
        {
            get
            {
                return mode switch
                {
                    TimePresetMode.RealTime => $"Hora Real ({DateTime.Now:HH:mm})",
                    TimePresetMode.Daylight => "Dia Limpo",
                    TimePresetMode.GoldenHour => "Pôr do Sol",
                    TimePresetMode.Night => "Noite Urbana",
                    _ => "Pôr do Sol"
                };
            }
        }

        private void Awake()
        {
            EnsureVolumeOverrides();
            ApplyAtmosphere();
        }

        private void Update()
        {
            if (mode == TimePresetMode.RealTime)
            {
                ApplyAtmosphere();
            }
        }

        public void CycleMode()
        {
            mode = (TimePresetMode)(((int)mode + 1) % 4);
            ApplyAtmosphere();
        }

        public void SetMode(TimePresetMode newMode)
        {
            mode = newMode;
            ApplyAtmosphere();
        }

        public void ToggleTiltShift()
        {
            tiltShiftEnabled = !tiltShiftEnabled;
            ApplyTiltShift();
        }

        public void ApplyAtmosphere()
        {
            float hour = GetEffectiveHour();

            // Compute normalized solar elevation (0 at horizon, 1 at noon, negative at night)
            float sunAngleDeg = ((hour - 6f) / 12f) * 180f;
            float elevationRad = Mathf.Deg2Rad * sunAngleDeg;
            float sinElev = Mathf.Sin(elevationRad);

            float pitchDeg;
            float yawDeg;
            Color sunColor;
            float sunIntensity;
            Color fogColor;
            float fogDensity;
            Color skyAmbient;
            Color equatorAmbient;
            Color groundAmbient;
            float nightFactor;

            if (sinElev <= 0.04f)
            {
                // Crisp urban night (warm emissive windows pop against deep slate blue)
                pitchDeg = 28f;
                yawDeg = -130f;
                sunColor = new Color(0.45f, 0.58f, 0.86f, 1f);
                sunIntensity = 0.55f;
                fogColor = new Color(0.08f, 0.11f, 0.18f, 1f);
                fogDensity = 0.0014f;
                skyAmbient = new Color(0.10f, 0.14f, 0.24f, 1f);
                equatorAmbient = new Color(0.14f, 0.16f, 0.22f, 1f);
                groundAmbient = new Color(0.07f, 0.07f, 0.09f, 1f);
                nightFactor = 1.0f;
            }
            else if (sinElev < 0.32f)
            {
                // Golden hour (Cities: Skylines 2 signature long crisp shadows + golden-blue horizon)
                float t = Mathf.InverseLerp(0.04f, 0.32f, sinElev);
                pitchDeg = Mathf.Lerp(11f, 22f, t);
                yawDeg = hour < 12f ? 70f : -122f;
                sunColor = Color.Lerp(new Color(1.0f, 0.66f, 0.38f, 1f), new Color(1.0f, 0.85f, 0.64f, 1f), t);
                sunIntensity = Mathf.Lerp(2.2f, 2.75f, t);
                fogColor = Color.Lerp(new Color(0.84f, 0.62f, 0.46f, 1f), new Color(0.76f, 0.78f, 0.82f, 1f), t);
                fogDensity = 0.00095f;
                skyAmbient = new Color(0.38f, 0.52f, 0.76f, 1f);
                equatorAmbient = Color.Lerp(new Color(0.85f, 0.58f, 0.39f, 1f), new Color(0.75f, 0.72f, 0.68f, 1f), t);
                groundAmbient = new Color(0.20f, 0.19f, 0.18f, 1f);
                nightFactor = Mathf.Lerp(0.72f, 0.22f, t);
            }
            else
            {
                // Clean daylight (crisp realism, cool distant atmospheric haze)
                float t = Mathf.InverseLerp(0.32f, 1.0f, sinElev);
                pitchDeg = Mathf.Lerp(24f, 64f, t);
                yawDeg = Mathf.Lerp(-105f, -45f, t);
                sunColor = new Color(1.0f, 0.96f, 0.90f, 1f);
                sunIntensity = Mathf.Lerp(2.8f, 3.2f, t);
                fogColor = new Color(0.68f, 0.79f, 0.91f, 1f);
                fogDensity = 0.00075f;
                skyAmbient = new Color(0.48f, 0.65f, 0.88f, 1f);
                equatorAmbient = new Color(0.70f, 0.76f, 0.82f, 1f);
                groundAmbient = new Color(0.26f, 0.25f, 0.23f, 1f);
                nightFactor = 0.02f;
            }

            if (sunLight != null)
            {
                sunLight.transform.rotation = Quaternion.Euler(pitchDeg, yawDeg, 0f);
                sunLight.color = sunColor;
                sunLight.intensity = sunIntensity;
                sunLight.shadows = LightShadows.Soft;
                sunLight.shadowStrength = 0.85f;
                RenderSettings.sun = sunLight;
            }

            RenderSettings.fog = true;
            RenderSettings.fogMode = FogMode.ExponentialSquared;
            RenderSettings.fogColor = fogColor;
            RenderSettings.fogDensity = fogDensity;
            RenderSettings.ambientMode = AmbientMode.Trilight;
            RenderSettings.ambientSkyColor = skyAmbient;
            RenderSettings.ambientEquatorColor = equatorAmbient;
            RenderSettings.ambientGroundColor = groundAmbient;

            if (proceduralSkybox != null)
            {
                proceduralSkybox.SetFloat("_AtmosphereThickness", nightFactor > 0.8f ? 0.45f : (nightFactor > 0.3f ? 1.45f : 0.95f));
                proceduralSkybox.SetFloat("_Exposure", nightFactor > 0.8f ? 0.35f : 1.12f);
                RenderSettings.skybox = proceduralSkybox;
            }

            Shader.SetGlobalFloat(NightFactorShaderId, nightFactor);
            ApplyTiltShift();
        }

        private float GetEffectiveHour()
        {
            return mode switch
            {
                TimePresetMode.Daylight => 11.2f,
                TimePresetMode.GoldenHour => 17.55f,
                TimePresetMode.Night => 21.5f,
                _ => (float)(DateTime.Now.Hour + DateTime.Now.Minute / 60.0)
            };
        }

        private void EnsureVolumeOverrides()
        {
            if (globalVolume == null || globalVolume.sharedProfile == null) return;
            var profile = globalVolume.sharedProfile;

            if (!profile.TryGet(out Tonemapping tone))
            {
                tone = profile.Add<Tonemapping>(true);
            }
            tone.mode.overrideState = true;
            tone.mode.value = TonemappingMode.ACES;

            if (!profile.TryGet(out Bloom bloom))
            {
                bloom = profile.Add<Bloom>(true);
            }
            bloom.threshold.overrideState = true;
            bloom.threshold.value = 1.05f;
            bloom.intensity.overrideState = true;
            bloom.intensity.value = 0.35f;
            bloom.scatter.overrideState = true;
            bloom.scatter.value = 0.60f;

            if (!profile.TryGet(out _depthOfField))
            {
                _depthOfField = profile.Add<DepthOfField>(true);
            }
            _depthOfField.mode.overrideState = true;
            _depthOfField.mode.value = DepthOfFieldMode.Gaussian;
            _depthOfField.gaussianStart.overrideState = true;
            _depthOfField.gaussianStart.value = 45f;
            _depthOfField.gaussianEnd.overrideState = true;
            _depthOfField.gaussianEnd.value = 220f;
            _depthOfField.gaussianMaxRadius.overrideState = true;
            _depthOfField.gaussianMaxRadius.value = 0.65f;
        }

        private void ApplyTiltShift()
        {
            if (_depthOfField != null)
            {
                _depthOfField.active = tiltShiftEnabled;
            }
        }
    }
}
