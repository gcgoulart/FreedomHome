using System;
using System.Collections.Generic;
using FreedomHome.Core.Finance;
using FreedomHome.Core.SaveSync;
using FreedomHome.Core.TravelClock;
using FreedomHome.Map.Cesium;
using FreedomHome.Map.CityVisuals;
using FreedomHome.Services.APIs;
using UnityEngine;

namespace FreedomHome.Core
{
    public sealed class FreedomHomeGameManager : MonoBehaviour
    {
        public CesiumWorldController worldController;
        public AerialMapCameraController aerialCamera;
        public AtmosphereAndTimeController atmosphere;

        public GameSaveData SaveData { get; private set; }
        public FinanceVaultService Finance { get; private set; }
        public TravelClockService TravelClock { get; private set; }

        public bool IsCalculatingRoute { get; private set; }
        public CityInfo PreviewDestination { get; private set; }
        public RouteCalculationResult PreviewRoute { get; private set; }

        public event Action OnStateUpdated;
        public event Action<string> OnToastMessage;

        private float _saveTimer;

        private void Awake()
        {
            Application.targetFrameRate = 60;
            Screen.sleepTimeout = SleepTimeout.NeverSleep;

            SaveData = GameSaveStore.LoadOrCreate();
            Finance = new FinanceVaultService(SaveData);
            TravelClock = new TravelClockService(SaveData);

            Finance.OnFinanceChanged += NotifyChanged;
            Finance.OnCelebrationEvent += msg => OnToastMessage?.Invoke(msg);
            Finance.OnStormDayTriggered += amount =>
            {
                OnToastMessage?.Invoke($"Dia de tempestade: saque de R$ {amount:F0}. A Ducato se abrigou em segurança sem quebrar.");
                if (atmosphere != null) atmosphere.SetMode(TimePresetMode.Night);
            };

            TravelClock.OnLowFuelReserveAlert += msg => OnToastMessage?.Invoke(msg);
            TravelClock.OnTripArrived += cityName =>
            {
                OnToastMessage?.Invoke($"Você chegou a {cityName}! Novo destino registrado em São Paulo.");
                PreviewRoute = null;
                PreviewDestination = null;
                if (worldController != null) worldController.ClearRouteLine();
                NotifyChanged();
            };
        }

        private void Start()
        {
            if (worldController != null)
            {
                worldController.InitializeTokensAndTilesets();
            }

            // Immediately evaluate offline UTC progress if a trip was active while app was closed
            var snap = TravelClock.EvaluateNow();
            float initialHeading = snap.isTraveling ? (float)snap.headingDegrees : -48f; // Aligned with Av. Paulista roadway
            if (worldController != null)
            {
                worldController.SetVehicleGeoPosition(snap.latitude, snap.longitude, SaveData.currentHeight, initialHeading);
                if (snap.isTraveling && SaveData.activeTrip.waypoints != null && SaveData.activeTrip.waypoints.Count >= 2)
                {
                    worldController.DrawRoutePolyline(SaveData.activeTrip.waypoints);
                }
            }

            if (aerialCamera != null)
            {
                aerialCamera.FocusOnTargetImmediate();
            }

            NotifyChanged();
        }

        private void Update()
        {
            if (SaveData == null || TravelClock == null) return;

            if (SaveData.activeTrip.isTraveling)
            {
                var snap = TravelClock.EvaluateNow();
                if (worldController != null)
                {
                    worldController.SetVehicleGeoPosition(snap.latitude, snap.longitude, SaveData.currentHeight, (float)snap.headingDegrees);
                }

                _saveTimer += Time.deltaTime;
                if (_saveTimer >= 10f)
                {
                    _saveTimer = 0f;
                    GameSaveStore.Save(SaveData);
                }
                NotifyChanged();
            }
        }

        private void OnApplicationPause(bool pauseStatus)
        {
            if (pauseStatus && SaveData != null)
            {
                GameSaveStore.Save(SaveData);
            }
            else if (!pauseStatus && TravelClock != null && SaveData != null)
            {
                var snap = TravelClock.EvaluateNow();
                if (worldController != null)
                {
                    worldController.SetVehicleGeoPosition(snap.latitude, snap.longitude, SaveData.currentHeight, (float)snap.headingDegrees);
                }
                NotifyChanged();
            }
        }

        private void OnApplicationQuit()
        {
            if (SaveData != null) GameSaveStore.Save(SaveData);
        }

        public void SelectStartingCity(CityInfo city)
        {
            if (city == null) return;
            SaveData.hasChosenStartCity = true;
            SaveData.currentCityId = city.id;
            SaveData.currentCityName = city.name;
            SaveData.currentLatitude = city.latitude;
            SaveData.currentLongitude = city.longitude;
            SaveData.currentHeight = city.approxHeight;
            SaveData.activeTrip.isTraveling = false;
            SaveData.activeTrip.pausedForLowFuel = false;
            if (!SaveData.visitedCityIds.Contains(city.id))
            {
                SaveData.visitedCityIds.Add(city.id);
            }
            GameSaveStore.Save(SaveData);

            if (worldController != null)
            {
                worldController.ClearRouteLine();
                worldController.SetVehicleGeoPosition(city.latitude, city.longitude, city.approxHeight, 0f);
            }
            if (aerialCamera != null)
            {
                aerialCamera.FocusOnTargetImmediate();
            }

            OnToastMessage?.Invoke($"Partida definida em {city.name} (SP). Bem-vindo ao FreedomHome!");
            NotifyChanged();
        }

        public void RequestRoutePreview(CityInfo destination)
        {
            if (destination == null || IsCalculatingRoute) return;
            if (destination.id == SaveData.currentCityId && !SaveData.activeTrip.isTraveling)
            {
                OnToastMessage?.Invoke($"Você já está em {destination.name}.");
                return;
            }

            IsCalculatingRoute = true;
            PreviewDestination = destination;
            PreviewRoute = null;
            NotifyChanged();

            StartCoroutine(OpenRouteServiceClient.CalculateRoute(
                SaveData.currentLatitude,
                SaveData.currentLongitude,
                destination.latitude,
                destination.longitude,
                result =>
                {
                    IsCalculatingRoute = false;
                    if (result != null && result.success)
                    {
                        PreviewRoute = result;
                        if (worldController != null)
                        {
                            worldController.DrawRoutePolyline(result.waypoints);
                        }
                        double km = result.distanceMeters / 1000.0;
                        int mins = Mathf.RoundToInt((float)(result.durationSeconds / 60.0));
                        OnToastMessage?.Invoke($"Rota real ({result.providerUsed}): {km:F1} km • {mins / 60}h{mins % 60:D2}min até {destination.name}.");
                    }
                    else
                    {
                        OnToastMessage?.Invoke($"Não foi possível calcular rota: {result?.error ?? "erro de rede"}");
                    }
                    NotifyChanged();
                }));
        }

        public void ConfirmAndStartPreviewRoute()
        {
            if (PreviewDestination == null || PreviewRoute == null || !PreviewRoute.success)
            {
                OnToastMessage?.Invoke("Escolha uma cidade destino para calcular a rota primeiro.");
                return;
            }

            if (!TravelClock.CanStartTrip(PreviewDestination, out string blockReason))
            {
                OnToastMessage?.Invoke(blockReason);
                return;
            }

            var origin = SaoPauloCitiesCatalog.FindById(SaveData.currentCityId);
            TravelClock.StartTrip(origin, PreviewDestination, PreviewRoute);
            if (worldController != null)
            {
                worldController.DrawRoutePolyline(SaveData.activeTrip.waypoints);
            }
            OnToastMessage?.Invoke($"Na estrada rumo a {PreviewDestination.name}! O relógio real continua mesmo com o app fechado.");
            NotifyChanged();
        }

        public void RefuelAction()
        {
            if (Finance.TryRefuelFull(out float liters, out float cost))
            {
                OnToastMessage?.Invoke($"Abastecido +{liters:F1}L por R$ {cost:F0} em Moedas de Estrada.");
            }
            else
            {
                OnToastMessage?.Invoke("Tanque já cheio ou sem Moedas de Estrada suficientes.");
            }
        }

        public void MaintainAction()
        {
            if (Finance.TryPerformMaintenance(out float pts, out float cost))
            {
                OnToastMessage?.Invoke($"Revisão preventiva feita (+{pts:F0}%) por R$ {cost:F0} em Fichas de Oficina.");
            }
            else
            {
                OnToastMessage?.Invoke("Mecânica já em dia ou sem Fichas de Oficina suficientes.");
            }
        }

        public void ToggleDebugSpeed()
        {
            TravelClock.DebugTimeScale = TravelClock.DebugTimeScale > 1.5 ? 1.0 : 60.0;
            OnToastMessage?.Invoke(TravelClock.DebugTimeScale > 1.5
                ? "Modo prévia rápida ligado (60x) para testar movimento."
                : "Relógio real restaurado (1x tempo real).");
            NotifyChanged();
        }

        private void NotifyChanged() => OnStateUpdated?.Invoke();
    }
}
